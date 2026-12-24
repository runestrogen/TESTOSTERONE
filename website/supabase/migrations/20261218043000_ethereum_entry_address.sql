-- Founders 50 entry addresses are Ethereum addresses.
--
-- This file is NOT applied to production by this change.
-- Do not run supabase db push.
-- Apply it only after 20261217224500_admin_lockdown.sql, and only when the
-- matching Ethereum website and register function are ready. Existing rows
-- are left in place.
-- The eligible-address check allows the existing pending row to remain.
-- A new or changed wallet must match 0x and 40 hex
-- characters. The existing non-Ethereum row stays pending and is not
-- rewritten. ethereum_wallet is computed from the stored address.
-- That row cannot become eligible, and the public tracker omits it,
-- until an administrator replaces the address on the same row.
-- A second row with the same address in another case is
-- rejected by giveaway_entries_wallet_identity_unique.
-- EIP-55 checksums are enforced in the edge functions. This database
-- does not reimplement keccak.
-- New registrations also require the same X handle and submission-link
-- shape as the website and the register function. The existing row is
-- not rewritten, and a later notes or status change does not recheck
-- an older handle.

create or replace function public.tst_clean_social_handle(p_social_handle text)
returns text
language plpgsql
immutable
set search_path to ''
as $function$
declare
    clean_handle text;
begin
    clean_handle := btrim(coalesce(p_social_handle, ''));

    if left(clean_handle, 1) = '@' then
        clean_handle := btrim(substr(clean_handle, 2));
    end if;

    if clean_handle !~ '^[A-Za-z0-9_]{1,15}$' then
        raise exception 'Invalid social handle';
    end if;

    return clean_handle;
end;
$function$;

alter function public.tst_clean_social_handle(text) owner to postgres;

revoke all on function public.tst_clean_social_handle(text)
    from public, anon, authenticated, service_role;

create or replace function public.tst_clean_submission_url(p_submission_url text)
returns text
language plpgsql
immutable
set search_path to ''
as $function$
declare
    clean_url text;
begin
    clean_url := nullif(btrim(coalesce(p_submission_url, '')), '');

    if clean_url is null then
        return null;
    end if;

    if char_length(clean_url) > 2048
       or clean_url !~ '^https://(www\.)?(x\.com|twitter\.com)/' then
        raise exception 'Invalid submission URL';
    end if;

    return clean_url;
end;
$function$;

alter function public.tst_clean_submission_url(text) owner to postgres;

revoke all on function public.tst_clean_submission_url(text)
    from public, anon, authenticated, service_role;

create or replace function public.submit_tst_entry(
    p_wallet_address text,
    p_social_handle text,
    p_submission_url text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
    new_entry_id uuid;
    clean_wallet text;
    clean_handle text;
    clean_url text;
begin
    clean_wallet := btrim(p_wallet_address);

    if clean_wallet is null
       or clean_wallet !~ '^0x[0-9a-fA-F]{40}$' then
        raise exception 'Invalid Ethereum wallet address format';
    end if;

    clean_handle := public.tst_clean_social_handle(p_social_handle);
    clean_url := public.tst_clean_submission_url(p_submission_url);

    insert into public.giveaway_entries (
        wallet_address,
        social_handle,
        submission_url,
        status
    )
    values (
        clean_wallet,
        clean_handle,
        clean_url,
        'pending'
    )
    returning id into new_entry_id;

    return new_entry_id;
end;
$function$;

alter function public.submit_tst_entry(text, text, text) owner to postgres;

revoke all on function public.submit_tst_entry(text, text, text)
    from public, anon, authenticated;
grant execute on function public.submit_tst_entry(text, text, text) to service_role;

create or replace function public.enforce_tst_eligibility()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    if new.status = 'eligible'
       and btrim(new.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
        raise exception
            'Ethereum wallet correction required before this participant can become eligible.';
    end if;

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

revoke all on function public.enforce_tst_eligibility()
    from public, anon, authenticated;
grant execute on function public.enforce_tst_eligibility() to service_role;

comment on function public.submit_tst_entry(text, text, text) is
    'Service-role registration. Accepts an Ethereum 0x address with 40 hex characters, a 1 to 15 character X handle, and an optional https X or Twitter submission link.';

-- Case-variant duplicates. The older unique index compares the trimmed
-- text as stored, so 0xabc and 0xABC can both exist. This index closes that.
create unique index giveaway_entries_wallet_identity_unique
    on public.giveaway_entries (lower(btrim(wallet_address)));

create or replace function public.enforce_tst_wallet_format()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    if tg_op = 'UPDATE' and new.wallet_address is not distinct from old.wallet_address then
        return new;
    end if;

    if new.wallet_address is null
       or btrim(new.wallet_address) !~ '^0x[0-9a-fA-F]{40}$' then
        raise exception 'Invalid Ethereum wallet address format';
    end if;

    return new;
end;
$function$;

alter function public.enforce_tst_wallet_format() owner to postgres;

revoke all on function public.enforce_tst_wallet_format()
    from public, anon, authenticated;
grant execute on function public.enforce_tst_wallet_format() to service_role;

drop trigger if exists enforce_tst_wallet_format_trigger on public.giveaway_entries;

create trigger enforce_tst_wallet_format_trigger
    before insert or update of wallet_address
    on public.giveaway_entries
    for each row
    execute function public.enforce_tst_wallet_format();

-- Second layer for new rows and for a later handle or link change.
-- An existing row is left unchanged. A notes or status update does not
-- revalidate an older handle.
create or replace function public.enforce_tst_registration_fields()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
    if tg_op = 'UPDATE'
       and new.social_handle is not distinct from old.social_handle
       and new.submission_url is not distinct from old.submission_url then
        return new;
    end if;

    new.social_handle := public.tst_clean_social_handle(new.social_handle);
    new.submission_url := public.tst_clean_submission_url(new.submission_url);
    return new;
end;
$function$;

alter function public.enforce_tst_registration_fields() owner to postgres;

revoke all on function public.enforce_tst_registration_fields()
    from public, anon, authenticated;
grant execute on function public.enforce_tst_registration_fields() to service_role;

drop trigger if exists enforce_tst_registration_fields_trigger
    on public.giveaway_entries;

create trigger enforce_tst_registration_fields_trigger
    before insert or update of social_handle, submission_url
    on public.giveaway_entries
    for each row
    execute function public.enforce_tst_registration_fields();

-- The public tracker keeps the shortened address: first four characters,
-- an ellipsis, and the last four characters. Full addresses are not
-- returned. Ethereum entries only. A preserved non-Ethereum registration
-- stays in the table and is omitted here. Notes, handles, and emails are
-- not in this return. Follow remains a column and is not one of the four
-- eligibility checks. An older row is not rewritten. This function stays
-- read-only.
create or replace function public.get_tst_public_entries()
returns table(
    participant_number bigint,
    wallet_display text,
    entry_status text,
    x_liked_status text,
    x_followed_status text,
    x_reposted_status text,
    x_wallet_commented_status text,
    discord_joined_status text
)
language sql
stable
security definer
set search_path to ''
as $function$
    select
        row_number() over (order by e.submitted_at asc, e.id asc),
        left(e.wallet_address, 4) || '...' || right(e.wallet_address, 4),
        e.status,
        e.x_liked_status,
        e.x_followed_status,
        e.x_reposted_status,
        e.x_wallet_commented_status,
        e.discord_joined_status
    from public.giveaway_entries e
    where e.status in ('pending', 'eligible')
      and btrim(e.wallet_address) ~ '^0x[0-9a-fA-F]{40}$'
    order by e.submitted_at asc, e.id asc
    limit 50;
$function$;

alter function public.get_tst_public_entries() owner to postgres;

revoke all on function public.get_tst_public_entries()
    from public, anon, authenticated, service_role;
grant execute on function public.get_tst_public_entries()
    to anon, authenticated, service_role;

comment on function public.get_tst_public_entries() is
    'Public Founders 50 list. wallet_display is the first four and last four characters. A non-Ethereum registration is omitted. Private notes and handles are omitted.';

-- Computed flag. This does not update or delete existing rows.
alter table public.giveaway_entries
    add column ethereum_wallet boolean
    generated always as (
        btrim(wallet_address) ~ '^0x[0-9a-fA-F]{40}$'
    ) stored;

alter table public.giveaway_entries
    add constraint giveaway_entries_eligible_requires_ethereum
    check (
        status is distinct from 'eligible'
        or btrim(wallet_address) ~ '^0x[0-9a-fA-F]{40}$'
    );

comment on column public.giveaway_entries.ethereum_wallet is
    'True when the stored address is an Ethereum 0x address with 40 hex characters. The value is computed from wallet_address.';

-- The matching register function inserts through submit_tst_entry.
-- Deploy that function immediately after this file. The previously
-- deployed register function inserts into giveaway_entries directly and
-- cannot register once these grants are revoked.
revoke all on table public.giveaway_entries from service_role;
revoke all on table public.giveaway_winners from service_role;
revoke all on table public.giveaway_claims from service_role;
