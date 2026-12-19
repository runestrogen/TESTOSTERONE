-- Admin lockdown phase 2 for Founders 50.
--
-- This file is NOT applied to production by this change.
-- Do not run supabase db push. Do not mark the baseline migration applied.
-- Apply it only after 20261217223000_admin_boundary.sql, after
-- founders-50-admin is deployed, and after the live website admin screen
-- calls that function. The live registration form must still match the
-- deployed register function. Applying this file revokes browser table
-- writes. The previous admin screen stops working. Rolling the website
-- back does not restore those writes.
--
-- What it does:
-- 1. Shortens get_tst_public_winners to a wallet display. Full addresses stay
--    on giveaway_entries for the admin function.
-- 2. Drops the permissive "TST admins manage *" policies. With those policies
--    gone, restoring a table grant later does not reopen browser writes.
--    postgres still bypasses row level security. service_role also bypasses
--    row level security, but a missing table grant still denies the statement.
-- 3. Revokes anon, authenticated, and service_role table rights on the
--    giveaway tables. service_role keeps SELECT and INSERT on
--    giveaway_entries so the live register function can keep inserting, and
--    SELECT on tst_admins so founders-50-admin can check membership.
--    UPDATE and DELETE are revoked so routine admin changes cannot bypass
--    apply_tst_admin_entry.
-- 4. Forces row level security. Grants plus the missing client policies are
--    what stop browser clients. Bypass roles are not stopped by FORCE.
-- 5. Narrows default privileges for objects later created by postgres.
--    supabase_admin defaults are attempted and skipped with a warning if this
--    migration role is not allowed to change them.
--
-- The Ethereum migration later revokes the remaining service_role table
-- rights. Deploy the register function that calls submit_tst_entry
-- immediately after that later file.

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

-- The live register function still inserts giveaway_entries directly.
-- Keep INSERT and SELECT until 20261218043000_ethereum_entry_address.sql,
-- which is applied immediately before the register function that calls
-- submit_tst_entry. UPDATE and DELETE are revoked here so routine admin
-- changes cannot bypass apply_tst_admin_entry.
revoke all on table public.giveaway_entries from public, anon, authenticated, service_role;
revoke all on table public.giveaway_winners from public, anon, authenticated, service_role;
revoke all on table public.giveaway_claims from public, anon, authenticated, service_role;
revoke all on table public.tst_admins from public, anon, authenticated, service_role;

grant select, insert on table public.giveaway_entries to service_role;
grant select on table public.tst_admins to service_role;

alter table public.giveaway_entries force row level security;
alter table public.giveaway_winners force row level security;
alter table public.giveaway_claims force row level security;
alter table public.tst_admins force row level security;

comment on function public.get_tst_public_winners() is
    'Public winner list. wallet_display is the first four and last four characters of the entry address.';
