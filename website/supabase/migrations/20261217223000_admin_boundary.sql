-- Admin boundary for Founders 50.
--
-- This file is NOT applied to production by this change.
-- Do not run supabase db push. Do not mark the baseline migration applied.
-- Do not run this file until the founders-50-admin edge function and the
-- website that calls it are ready to ship in the same maintenance window.
-- Applying it revokes browser table writes. The current admin screen stops
-- working until that edge function and the updated website are deployed.
--
-- The baseline snapshot stays a record of the schema as it was on
-- 2026-12-17. This migration is the later, scoped change.
--
-- What it does:
-- 1. Adds an append-only admin_audit_log that client roles cannot read or edit.
-- 2. Adds apply_tst_admin_entry, executable by service_role only. The function
--    checks tst_admins, validates the payload, writes the row, and writes the
--    audit row in the same transaction.
-- 3. Shortens get_tst_public_winners to a wallet display. Full addresses stay
--    on giveaway_entries for the admin function.
-- 4. Revokes anon and authenticated table rights on the giveaway tables.
-- 5. Drops the permissive "TST admins manage *" policies. With those policies
--    gone, restoring a table grant later does not reopen browser writes.
--    postgres and service_role still bypass row level security.
-- 6. Forces row level security. Grants plus the missing client policies are
--    what stop browser clients. Bypass roles are not stopped by FORCE.
-- 7. Narrows default privileges for objects later created by postgres.
--    supabase_admin defaults are attempted and skipped with a warning if this
--    migration role is not allowed to change them.
--
-- New entries must be Ethereum addresses: 0x and 40 hex characters.
-- EIP-55 is enforced by the edge functions before this function runs.
-- Eligibility uses the four published checks: like, repost, wallet comment,
-- and Discord. The older follow column is no longer required.

alter default privileges for role postgres in schema public
    revoke all on tables from anon, authenticated;

alter default privileges for role postgres in schema public
    revoke all on sequences from anon, authenticated;

alter default privileges for role postgres in schema public
    revoke all on functions from public, anon, authenticated;

do $defaults$
begin
    execute 'alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on sequences from anon, authenticated';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on functions from public, anon, authenticated';
exception
    when insufficient_privilege or undefined_object then
        raise warning 'supabase_admin default privileges were not changed. A superuser still needs to revoke anon and authenticated defaults for objects created by that role.';
end
$defaults$;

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
            'entry.delete'::text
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

create or replace function public.apply_tst_admin_entry(
    p_admin_user_id uuid,
    p_action text,
    p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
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
begin
    if p_admin_user_id is null
       or not exists (
            select 1
            from public.tst_admins
            where user_id = p_admin_user_id
       )
    then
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
                    'discord_joined_status', e.discord_joined_status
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
            p_admin_user_id,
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
            p_admin_user_id,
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

    if p_action not in ('update', 'delete') then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    v_entry_text := lower(btrim(coalesce(v_payload->>'entryId', '')));

    if v_entry_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
        return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;

    v_entry_id := v_entry_text::uuid;

    if p_action = 'delete' then
        delete from public.giveaway_entries
        where id = v_entry_id
        returning * into v_before;

        if not found then
            return jsonb_build_object('ok', false, 'code', 'not_found');
        end if;

        insert into public.admin_audit_log (
            admin_user_id,
            action,
            record_table,
            record_id,
            before_state,
            after_state
        )
        values (
            p_admin_user_id,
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
        p_admin_user_id,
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
        return jsonb_build_object('ok', false, 'code', 'invalid');
    when raise_exception then
        if sqlerrm like '%requirements verified%' then
            return jsonb_build_object('ok', false, 'code', 'not_eligible');
        end if;
        raise;
end;
$function$;

alter function public.apply_tst_admin_entry(uuid, text, jsonb) owner to postgres;

revoke all on function public.apply_tst_admin_entry(uuid, text, jsonb)
    from public, anon, authenticated;

grant execute on function public.apply_tst_admin_entry(uuid, text, jsonb) to service_role;

drop function public.get_tst_public_winners();

create function public.get_tst_public_winners()
returns table(
    wallet_display text,
    allocation integer,
    announced_at timestamp with time zone
)
language sql
stable
security definer
set search_path to ''
as $function$
    select
        left(e.wallet_address, 4) || '...' || right(e.wallet_address, 4),
        w.allocation,
        w.announced_at
    from public.giveaway_winners w
    join public.giveaway_entries e
        on e.id = w.entry_id
    where e.status = 'eligible'
    order by w.announced_at asc;
$function$;

alter function public.get_tst_public_winners() owner to postgres;

revoke all on function public.get_tst_public_winners() from public, anon, authenticated, service_role;
grant execute on function public.get_tst_public_winners() to anon, authenticated, service_role;

drop policy if exists "TST admins manage entries" on public.giveaway_entries;
drop policy if exists "TST admins manage winners" on public.giveaway_winners;
drop policy if exists "TST admins manage claims" on public.giveaway_claims;

revoke all on table public.giveaway_entries from public, anon, authenticated;
revoke all on table public.giveaway_winners from public, anon, authenticated;
revoke all on table public.giveaway_claims from public, anon, authenticated;
revoke all on table public.tst_admins from public, anon, authenticated;

grant all on table public.giveaway_entries to service_role;
grant all on table public.giveaway_winners to service_role;
grant all on table public.giveaway_claims to service_role;
grant all on table public.tst_admins to service_role;

alter table public.giveaway_entries force row level security;
alter table public.giveaway_winners force row level security;
alter table public.giveaway_claims force row level security;
alter table public.tst_admins force row level security;

revoke all on function public.enforce_tst_eligibility() from public, anon, authenticated;
grant execute on function public.enforce_tst_eligibility() to service_role;

comment on table public.admin_audit_log is
    'Append-only record of Founders 50 admin actions. Client roles have no privileges. States store verification status and a shortened wallet, not notes or a full address.';

comment on function public.apply_tst_admin_entry(uuid, text, jsonb) is
    'Service-role admin mutation. Checks tst_admins, then writes the entry and the audit row together.';

comment on function public.get_tst_public_winners() is
    'Public winner list. wallet_display is the first four and last four characters of the entry address.';
