-- Founders 50 entry addresses are Ethereum addresses.
--
-- This file is NOT applied to production by this change.
-- Do not run supabase db push.
-- Apply it with 20261217223000_admin_boundary.sql only when the matching
-- website and edge functions are ready. Existing rows are left in place.
-- There is no new table check, so an older Solana entry does not block
-- this migration. A new or changed wallet must match 0x and 40 hex
-- characters. A second row with the same address in another case is
-- rejected by giveaway_entries_wallet_identity_unique.
-- EIP-55 checksums are enforced in the edge functions. This database
-- does not reimplement keccak.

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
begin
    clean_wallet := btrim(p_wallet_address);

    if clean_wallet is null
       or clean_wallet !~ '^0x[0-9a-fA-F]{40}$' then
        raise exception 'Invalid Ethereum wallet address format';
    end if;

    if p_social_handle is null or btrim(p_social_handle) = '' then
        raise exception 'Social handle is required';
    end if;

    insert into public.giveaway_entries (
        wallet_address,
        social_handle,
        submission_url,
        status
    )
    values (
        clean_wallet,
        btrim(p_social_handle),
        p_submission_url,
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
    'Service-role registration. Accepts an Ethereum 0x address with 40 hex characters.';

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

-- The public tracker shows the recorded public address. Notes, handles,
-- and emails are not in this return. Follow remains a column and is not
-- one of the four eligibility checks. An older row is not rewritten.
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
        e.wallet_address,
        e.status,
        e.x_liked_status,
        e.x_followed_status,
        e.x_reposted_status,
        e.x_wallet_commented_status,
        e.discord_joined_status
    from public.giveaway_entries e
    where e.status in ('pending', 'eligible')
    order by e.submitted_at asc, e.id asc
    limit 50;
$function$;

comment on function public.get_tst_public_entries() is
    'Public Founders 50 list. wallet_display is the recorded public address. Private notes and handles are omitted.';
