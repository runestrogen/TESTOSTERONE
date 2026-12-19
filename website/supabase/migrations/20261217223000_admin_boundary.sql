-- Admin boundary phase 1 for Founders 50.
--
-- This file is NOT applied to production by this change.
-- Do not run supabase db push. Do not mark the baseline migration applied.
-- Deploy founders-50-admin before this file. The live website does not call
-- that function, and the function fails closed until apply_tst_admin_entry
-- exists.
--
-- This phase is additive. It does not drop the live admin policies, revoke
-- browser table writes, force row level security on the giveaway tables,
-- shorten public winner addresses, or narrow default privileges. The current
-- admin screen can keep writing giveaway_entries while the new RPC is
-- verified. Browser writes stop only in
-- 20261217224500_admin_lockdown.sql, after a website that calls
-- founders-50-admin is live and registration still uses the current form.
--
-- The baseline snapshot stays a record of the schema as it was on
-- 2026-12-17. This migration is the later, scoped change.
--
-- What it does:
-- 1. Adds an append-only admin_audit_log that client roles cannot read or edit.
-- 2. Adds apply_tst_admin_entry, executable by authenticated only. The function
--    reads the caller from auth.uid() and the assurance level from the verified
--    JWT. It requires aal2 and tst_admins membership, ignores caller-supplied
--    user ids and assurance flags, validates the payload, writes the row, and
--    writes the audit row in the same transaction. service_role cannot execute
--    this function.
-- 3. Replaces enforce_tst_eligibility with the four published checks so the
--    new RPC can mark an Ethereum row eligible while follow is still pending.
-- 4. Adds a table trigger that keeps a non-Ethereum registration pending and
--    undeletable until the wallet is corrected.
--
-- Admin create requires an Ethereum address: 0x and 40 hex characters.
-- EIP-55 is enforced by the edge functions before this function runs.
-- The live register function still inserts through service_role until the
-- Ethereum migration, so this file does not yet reject a non-Ethereum insert.
-- Eligibility uses the four published checks: like, repost, wallet comment,
-- and Discord. The older follow column remains and is no longer required.
-- A stored address that is not Ethereum stays pending until the wallet
-- is corrected. It cannot become eligible, its status cannot change, and
-- it cannot be deleted. Those refusals are enforced in
-- apply_tst_admin_entry and by a table trigger. correct_wallet replaces
-- that address on the same row and does not delete the registration or
-- change its status.

create table public.admin_audit_log (
    id uuid not null default gen_random_uuid(),
    admin_user_id uuid not null,
    action text not null,
    record_table text not null default 'giveaway_entries',
    record_id uuid,
    before_state jsonb,
    after_state jsonb,
    created_at timestamp with time zone not null default now(),
    constraint admin_audit_log_pkey primary key (id),
    constraint admin_audit_log_action_check check (
        action = any (array[
            'entry.list'::text,
            'entry.create'::text,
            'entry.update'::text,
            'entry.delete'::text,
            'entry.correct_wallet'::text
        ])
    ),
    constraint admin_audit_log_record_table_check check (
        record_table = 'giveaway_entries'::text
    ),
    constraint admin_audit_log_state_privacy_check check (
        (
            before_state is null
            or not jsonb_exists_any(
                before_state,
                array['notes', 'wallet_address', 'social_handle', 'email']
            )
        )
        and (
            after_state is null
            or not jsonb_exists_any(
                after_state,
                array['notes', 'wallet_address', 'social_handle', 'email']
            )
        )
    )
);

create index admin_audit_log_created_at_idx
    on public.admin_audit_log using btree (created_at desc);

alter table public.admin_audit_log enable row level security;
alter table public.admin_audit_log force row level security;
alter table public.admin_audit_log owner to postgres;

revoke all on table public.admin_audit_log from public, anon, authenticated, service_role;

create or replace function public.prevent_admin_audit_mutation()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    raise exception 'admin_audit_log is append-only';
end;
$function$;

alter function public.prevent_admin_audit_mutation() owner to postgres;

create trigger admin_audit_log_append_only
    before update or delete on public.admin_audit_log
    for each row
    execute function public.prevent_admin_audit_mutation();

create trigger admin_audit_log_no_truncate
    before truncate on public.admin_audit_log
    for each statement
    execute function public.prevent_admin_audit_mutation();

revoke all on function public.prevent_admin_audit_mutation() from public, anon, authenticated;
grant execute on function public.prevent_admin_audit_mutation() to service_role;

create or replace function public.tst_entry_audit_state(
    p_status text,
    p_x_liked text,
    p_x_followed text,
    p_x_reposted text,
    p_x_wallet text,
    p_discord text,
    p_wallet text,
    p_notes_changed boolean
)
returns jsonb
language sql
immutable
set search_path to ''
as $function$
    select jsonb_build_object(
        'status', p_status,
        'x_liked_status', p_x_liked,
        'x_followed_status', p_x_followed,
        'x_reposted_status', p_x_reposted,
        'x_wallet_commented_status', p_x_wallet,
        'discord_joined_status', p_discord,
        'wallet_display', case
            when p_wallet is null or char_length(p_wallet) < 8 then null
            else left(p_wallet, 4) || '...' || right(p_wallet, 4)
        end,
        'notes_changed', coalesce(p_notes_changed, false)
    );
$function$;

alter function public.tst_entry_audit_state(text, text, text, text, text, text, text, boolean) owner to postgres;

revoke all on function public.tst_entry_audit_state(text, text, text, text, text, text, text, boolean)
    from public, anon, authenticated, service_role;

drop function if exists public.apply_tst_admin_entry(uuid, text, jsonb);
drop function if exists public.apply_tst_admin_entry(text, jsonb);

create function public.apply_tst_admin_entry(
    p_action text,
    p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
    v_admin_user_id uuid;
    v_aal text;
    v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
    v_entry_id uuid;
    v_entry_text text;
    v_wallet text;
    v_handle text;
    v_url text;
    v_notes text;
    v_notes_changed boolean := false;
    v_status text;
    v_x_liked text;
    v_x_followed text;
    v_x_reposted text;
    v_x_wallet text;
    v_discord text;
    v_before public.giveaway_entries%rowtype;
    v_after public.giveaway_entries%rowtype;
    v_entries jsonb;
    v_constraint text;
begin
    -- Identity and assurance come from the request JWT that PostgREST
    -- verified. Payload fields and function arguments are not trusted for
    -- either value. A service-role request has no user subject, so it fails
    -- closed even if it could execute this function.
    v_admin_user_id := auth.uid();
    v_aal := auth.jwt() ->> 'aal';

    if v_admin_user_id is null then
        return jsonb_build_object('ok', false, 'code', 'forbidden');
    end if;

    if v_aal is distinct from 'aal2' then
        return jsonb_build_object('ok', false, 'code', 'mfa');
    end if;

    if not exists (
        select 1
        from public.tst_admins
        where user_id = v_admin_user_id
    ) then
        return jsonb_build_object('ok', false, 'code', 'forbidden');
    end if;

    if p_action = 'list' then
        select coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'id', e.id,
                    'wallet_address', e.wallet_address,
                    'social_handle', e.social_handle,
                    'status', e.status,
                    'submitted_at', e.submitted_at,
                    'notes', e.notes,
                    'submission_url', e.submission_url,
                    'x_liked_status', e.x_liked_status,
                    'x_followed_status', e.x_followed_status,
                    'x_reposted_status', e.x_reposted_status,
                    'x_wallet_commented_status', e.x_wallet_commented_status,
                    'discord_joined_status', e.discord_joined_status,
                    'wallet_correction_required',
                        btrim(e.wallet_address) !~ '^0x[0-9a-fA-F]{40}$'
                )
                order by e.submitted_at asc, e.id asc
            ),
            '[]'::jsonb
        )
        into v_entries
        from (
            select *
            from public.giveaway_entries
            order by submitted_at asc, id asc
            limit 200
        ) e;

        insert into public.admin_audit_log (
            admin_user_id,
            action,
            record_table,
            record_id,
            before_state,
            after_state
        )
        values (
            v_admin_user_id,
            'entry.list',
            'giveaway_entries',
            null,
            null,
            null
        );

        return jsonb_build_object('ok', true, 'entries', v_entries);
    end if;

    if p_action = 'create' then
        v_wallet := btrim(coalesce(v_payload->>'walletAddress', ''));
        v_handle := regexp_replace(btrim(coalesce(v_payload->>'socialHandle', '')), '^@', '');
        v_url := nullif(btrim(coalesce(v_payload->>'submissionUrl', '')), '');
        v_notes := nullif(btrim(coalesce(v_payload->>'notes', '')), '');

        if v_wallet !~ '^0x[0-9a-fA-F]{40}$'
           or v_handle !~ '^[A-Za-z0-9_]{1,15}$'
           or (v_notes is not null and char_length(v_notes) > 2000)
           or (
                v_url is not null
                and (
                    char_length(v_url) > 2048
                    or v_url !~ '^https://(www\.)?(x\.com|twitter\.com)/'
                )
           )
        then
            return jsonb_build_object('ok', false, 'code', 'invalid');
        end if;

        insert into public.giveaway_entries (
            wallet_address,
            social_handle,
            submission_url,
            notes,
            status
        )
        values (
            v_wallet,
            v_handle,
            v_url,
            v_notes,
            'pending'
        )
        returning * into v_after;

        insert into public.admin_audit_log (
            admin_user_id,
            action,
            record_table,
            record_id,
            before_state,
            after_state
        )
        values (
            v_admin_user_id,
            'entry.create',
            'giveaway_entries',
            v_after.id,
            null,
            public.tst_entry_audit_state(
                v_after.status,
                v_after.x_liked_status,
                v_after.x_followed_status,
                v_after.x_reposted_status,
                v_after.x_wallet_commented_status,
                v_after.discord_joined_status,
                v_after.wallet_address,
                v_notes is not null
            )
        );

        return jsonb_build_object('ok', true, 'entryId', v_after.id);
    end if;

    if p_action = 'correct_wallet' then
        v_entry_text := lower(btrim(coalesce(v_payload->>'entryId', '')));
        v_wallet := btrim(coalesce(v_payload->>'walletAddress', ''));

        if v_entry_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
           or v_wallet !~ '^0x[0-9a-fA-F]{40}$' then
            return jsonb_build_object('ok', false, 'code', 'invalid');
        end if;

        v_entry_id := v_entry_text::uuid;

        select *
        into v_before
        from public.giveaway_entries
        where id = v_entry_id
        for update;

        if not found then
            return jsonb_build_object('ok', false, 'code', 'not_found');
        end if;

        update public.giveaway_entries
        set wallet_address = v_wallet
        where id = v_entry_id
        returning * into v_after;

        insert into public.admin_audit_log (
            admin_user_id,
            action,
            record_table,
            record_id,
            before_state,
            after_state
        )
        values (
            v_admin_user_id,
            'entry.correct_wallet',
            'giveaway_entries',
            v_after.id,
            public.tst_entry_audit_state(
                v_before.status,
                v_before.x_liked_status,
                v_before.x_followed_status,
                v_before.x_reposted_status,
                v_before.x_wallet_commented_status,
                v_before.discord_joined_status,
                v_before.wallet_address,
                false
            ),
            public.tst_entry_audit_state(
                v_after.status,
                v_after.x_liked_status,
                v_after.x_followed_status,
                v_after.x_reposted_status,
                v_after.x_wallet_commented_status,
                v_after.discord_joined_status,
                v_after.wallet_address,
                false
            )
        );

        return jsonb_build_object('ok', true);
    end if;

    if p_action not in ('update', 'delete') then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    v_entry_text := lower(btrim(coalesce(v_payload->>'entryId', '')));

    if v_entry_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    v_entry_id := v_entry_text::uuid;

    if p_action = 'delete' then
        select *
        into v_before
        from public.giveaway_entries
        where id = v_entry_id
        for update;

        if not found then
            return jsonb_build_object('ok', false, 'code', 'not_found');
        end if;

        if btrim(v_before.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
            return jsonb_build_object('ok', false, 'code', 'wallet_correction');
        end if;

        delete from public.giveaway_entries
        where id = v_entry_id;

        insert into public.admin_audit_log (
            admin_user_id,
            action,
            record_table,
            record_id,
            before_state,
            after_state
        )
        values (
            v_admin_user_id,
            'entry.delete',
            'giveaway_entries',
            v_before.id,
            public.tst_entry_audit_state(
                v_before.status,
                v_before.x_liked_status,
                v_before.x_followed_status,
                v_before.x_reposted_status,
                v_before.x_wallet_commented_status,
                v_before.discord_joined_status,
                v_before.wallet_address,
                false
            ),
            null
        );

        return jsonb_build_object('ok', true);
    end if;

    select *
    into v_before
    from public.giveaway_entries
    where id = v_entry_id
    for update;

    if not found then
        return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;

    v_status := v_before.status;
    v_x_liked := v_before.x_liked_status;
    v_x_followed := v_before.x_followed_status;
    v_x_reposted := v_before.x_reposted_status;
    v_x_wallet := v_before.x_wallet_commented_status;
    v_discord := v_before.discord_joined_status;
    v_notes := v_before.notes;

    if jsonb_exists(v_payload, 'status') then
        v_status := v_payload->>'status';
        if v_status not in ('pending', 'eligible', 'rejected') then
            return jsonb_build_object('ok', false, 'code', 'invalid');
        end if;
    end if;

    if jsonb_exists(v_payload, 'x_liked_status') then
        v_x_liked := v_payload->>'x_liked_status';
    end if;

    if jsonb_exists(v_payload, 'x_followed_status') then
        v_x_followed := v_payload->>'x_followed_status';
    end if;

    if jsonb_exists(v_payload, 'x_reposted_status') then
        v_x_reposted := v_payload->>'x_reposted_status';
    end if;

    if jsonb_exists(v_payload, 'x_wallet_commented_status') then
        v_x_wallet := v_payload->>'x_wallet_commented_status';
    end if;

    if jsonb_exists(v_payload, 'discord_joined_status') then
        v_discord := v_payload->>'discord_joined_status';
    end if;

    if v_x_liked not in ('pending', 'verified', 'rejected')
       or v_x_followed not in ('pending', 'verified', 'rejected')
       or v_x_reposted not in ('pending', 'verified', 'rejected')
       or v_x_wallet not in ('pending', 'verified', 'rejected')
       or v_discord not in ('pending', 'verified', 'rejected')
    then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    if jsonb_exists(v_payload, 'notes') then
        v_notes_changed := true;
        v_notes := nullif(btrim(coalesce(v_payload->>'notes', '')), '');
        if v_notes is not null and char_length(v_notes) > 2000 then
            return jsonb_build_object('ok', false, 'code', 'invalid');
        end if;
    end if;

    if not (
        jsonb_exists(v_payload, 'status')
        or jsonb_exists(v_payload, 'x_liked_status')
        or jsonb_exists(v_payload, 'x_followed_status')
        or jsonb_exists(v_payload, 'x_reposted_status')
        or jsonb_exists(v_payload, 'x_wallet_commented_status')
        or jsonb_exists(v_payload, 'discord_joined_status')
        or jsonb_exists(v_payload, 'notes')
    ) then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    if v_status is distinct from v_before.status
       and btrim(v_before.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
        return jsonb_build_object('ok', false, 'code', 'wallet_correction');
    end if;

    if v_status = 'eligible'
       and btrim(v_before.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
        return jsonb_build_object('ok', false, 'code', 'wallet_correction');
    end if;

    if v_status = 'eligible' and (
        v_x_liked <> 'verified'
        or v_x_reposted <> 'verified'
        or v_x_wallet <> 'verified'
        or v_discord <> 'verified'
    ) then
        return jsonb_build_object('ok', false, 'code', 'not_eligible');
    end if;

    update public.giveaway_entries
    set
        status = v_status,
        x_liked_status = v_x_liked,
        x_followed_status = v_x_followed,
        x_reposted_status = v_x_reposted,
        x_wallet_commented_status = v_x_wallet,
        discord_joined_status = v_discord,
        notes = v_notes,
        x_liked_verified_at = case
            when v_x_liked = 'verified' and v_before.x_liked_status is distinct from 'verified'
                then pg_catalog.now()
            when v_x_liked = 'verified' then v_before.x_liked_verified_at
            else null
        end,
        x_followed_verified_at = case
            when v_x_followed = 'verified' and v_before.x_followed_status is distinct from 'verified'
                then pg_catalog.now()
            when v_x_followed = 'verified' then v_before.x_followed_verified_at
            else null
        end,
        x_reposted_verified_at = case
            when v_x_reposted = 'verified' and v_before.x_reposted_status is distinct from 'verified'
                then pg_catalog.now()
            when v_x_reposted = 'verified' then v_before.x_reposted_verified_at
            else null
        end,
        x_wallet_commented_verified_at = case
            when v_x_wallet = 'verified' and v_before.x_wallet_commented_status is distinct from 'verified'
                then pg_catalog.now()
            when v_x_wallet = 'verified' then v_before.x_wallet_commented_verified_at
            else null
        end,
        discord_joined_verified_at = case
            when v_discord = 'verified' and v_before.discord_joined_status is distinct from 'verified'
                then pg_catalog.now()
            when v_discord = 'verified' then v_before.discord_joined_verified_at
            else null
        end,
        verified_at = case
            when v_status = 'eligible' and v_before.status is distinct from 'eligible'
                then pg_catalog.now()
            when v_status = 'eligible' then v_before.verified_at
            else null
        end
    where id = v_entry_id
    returning * into v_after;

    insert into public.admin_audit_log (
        admin_user_id,
        action,
        record_table,
        record_id,
        before_state,
        after_state
    )
    values (
        v_admin_user_id,
        'entry.update',
        'giveaway_entries',
        v_after.id,
        public.tst_entry_audit_state(
            v_before.status,
            v_before.x_liked_status,
            v_before.x_followed_status,
            v_before.x_reposted_status,
            v_before.x_wallet_commented_status,
            v_before.discord_joined_status,
            v_before.wallet_address,
            v_notes_changed
        ),
        public.tst_entry_audit_state(
            v_after.status,
            v_after.x_liked_status,
            v_after.x_followed_status,
            v_after.x_reposted_status,
            v_after.x_wallet_commented_status,
            v_after.discord_joined_status,
            v_after.wallet_address,
            v_notes_changed
        )
    );

    return jsonb_build_object('ok', true);
exception
    when unique_violation then
        return jsonb_build_object('ok', false, 'code', 'duplicate');
    when foreign_key_violation then
        return jsonb_build_object('ok', false, 'code', 'in_use');
    when check_violation then
        get stacked diagnostics v_constraint = constraint_name;
        if v_constraint = 'giveaway_entries_eligible_requires_ethereum' then
            return jsonb_build_object('ok', false, 'code', 'wallet_correction');
        end if;
        return jsonb_build_object('ok', false, 'code', 'invalid');
    when raise_exception then
        if sqlerrm like '%Ethereum wallet correction required%' then
            return jsonb_build_object('ok', false, 'code', 'wallet_correction');
        end if;
        if sqlerrm like '%requirements verified%' then
            return jsonb_build_object('ok', false, 'code', 'not_eligible');
        end if;
        raise;
end;
$function$;

alter function public.apply_tst_admin_entry(text, jsonb) owner to postgres;

revoke all on function public.apply_tst_admin_entry(text, jsonb)
    from public, anon, authenticated, service_role;

grant execute on function public.apply_tst_admin_entry(text, jsonb) to authenticated;

-- The admin RPC already requires only the four published checks.
-- Replace the older five-check trigger here so an Ethereum row can become
-- eligible after this migration, including in the window before the
-- Ethereum migration. The follow column stays. A non-Ethereum row still
-- cannot change status, because of the wallet-correction trigger below.
create or replace function public.enforce_tst_eligibility()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    if new.status = 'eligible' and (
        new.x_liked_status <> 'verified'
        or new.x_reposted_status <> 'verified'
        or new.x_wallet_commented_status <> 'verified'
        or new.discord_joined_status <> 'verified'
    ) then
        raise exception
            'A participant must have the four published requirements verified before becoming eligible.';
    end if;

    return new;
end;
$function$;

alter function public.enforce_tst_eligibility() owner to postgres;

revoke all on function public.enforce_tst_eligibility() from public, anon, authenticated;
grant execute on function public.enforce_tst_eligibility() to service_role;

comment on table public.admin_audit_log is
    'Append-only record of Founders 50 admin actions. Client roles have no privileges. States store verification status and a shortened wallet, not notes or a full address.';

comment on function public.apply_tst_admin_entry(text, jsonb) is
    'Authenticated admin mutation. Requires auth.uid(), JWT aal2, and tst_admins, then writes the entry and the audit row together.';

-- Table-level guard. apply_tst_admin_entry returns wallet_correction
-- before it writes. This trigger also stops a direct delete or status
-- change, including from the current browser admin screen, while the
-- stored wallet is not an Ethereum address. correct_wallet updates only
-- wallet_address, so this trigger does not block that correction.
create or replace function public.enforce_tst_pending_wallet_correction()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    if tg_op = 'DELETE' then
        if btrim(old.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
            raise exception
                'Ethereum wallet correction required before this registration can be removed.';
        end if;
        return old;
    end if;

    if btrim(old.wallet_address) !~ '^0x[0-9a-fA-F]{40}$'
       and new.status is distinct from old.status then
        raise exception
            'Ethereum wallet correction required before this registration status can change.';
    end if;

    return new;
end;
$function$;

alter function public.enforce_tst_pending_wallet_correction() owner to postgres;

revoke all on function public.enforce_tst_pending_wallet_correction()
    from public, anon, authenticated;
grant execute on function public.enforce_tst_pending_wallet_correction() to service_role;

drop trigger if exists enforce_tst_pending_wallet_correction_trigger
    on public.giveaway_entries;

create trigger enforce_tst_pending_wallet_correction_trigger
    before delete or update of status
    on public.giveaway_entries
    for each row
    execute function public.enforce_tst_pending_wallet_correction();
