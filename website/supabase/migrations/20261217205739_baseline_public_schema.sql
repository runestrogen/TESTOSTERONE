-- Baseline snapshot of the live public schema on 2026-12-17.
-- Tables, row level security, policies, functions, and grants. No rows.
--
-- Source: linked production catalog, read with
--   supabase db query --remote --read-only
-- pg_dump was not used. supabase db dump --remote requires Docker or Podman,
-- and neither is installed on this machine.
--
-- Does not include auth, storage, vault, or private.
-- public.check_founders50_rate_limit reads and writes
-- private.founders50_rate_limit_events, which is outside this file.
-- tst_admins.user_id references auth.users, which is also outside this file.
--
-- Do not run supabase db push with this file against production.
-- Do not mark this baseline applied on the remote. That writes migration history.

create table public.giveaway_entries (
    id uuid not null default gen_random_uuid(),
    wallet_address text not null,
    social_handle text,
    status text not null default 'pending'::text,
    submitted_at timestamp with time zone not null default now(),
    verified_at timestamp with time zone,
    notes text,
    submission_url text,
    x_liked_status text not null default 'pending'::text,
    x_followed_status text not null default 'pending'::text,
    x_reposted_status text not null default 'pending'::text,
    x_wallet_commented_status text not null default 'pending'::text,
    discord_joined_status text not null default 'pending'::text,
    x_liked_verified_at timestamp with time zone,
    x_followed_verified_at timestamp with time zone,
    x_reposted_verified_at timestamp with time zone,
    x_wallet_commented_verified_at timestamp with time zone,
    discord_joined_verified_at timestamp with time zone,
    constraint giveaway_entries_pkey primary key (id),
    constraint giveaway_entries_status_check check (status = any (array['pending'::text, 'eligible'::text, 'rejected'::text])),
    constraint x_liked_status_check check (x_liked_status = any (array['pending'::text, 'verified'::text, 'rejected'::text])),
    constraint x_followed_status_check check (x_followed_status = any (array['pending'::text, 'verified'::text, 'rejected'::text])),
    constraint x_reposted_status_check check (x_reposted_status = any (array['pending'::text, 'verified'::text, 'rejected'::text])),
    constraint x_wallet_commented_status_check check (x_wallet_commented_status = any (array['pending'::text, 'verified'::text, 'rejected'::text])),
    constraint discord_joined_status_check check (discord_joined_status = any (array['pending'::text, 'verified'::text, 'rejected'::text]))
);

create unique index giveaway_entries_wallet_unique
    on public.giveaway_entries using btree (trim(both from wallet_address));

create table public.giveaway_winners (
    id uuid not null default gen_random_uuid(),
    entry_id uuid not null,
    allocation integer not null default 10000,
    announced_at timestamp with time zone not null default now(),
    constraint giveaway_winners_pkey primary key (id),
    constraint giveaway_winners_entry_id_key unique (entry_id),
    constraint giveaway_winners_allocation_check check (allocation = 10000),
    constraint giveaway_winners_entry_id_fkey foreign key (entry_id) references public.giveaway_entries(id)
);

create table public.giveaway_claims (
    id uuid not null default gen_random_uuid(),
    winner_id uuid not null,
    claim_wallet text not null,
    transaction_hash text,
    claimed_at timestamp with time zone,
    constraint giveaway_claims_pkey primary key (id),
    constraint giveaway_claims_winner_id_key unique (winner_id),
    constraint giveaway_claims_transaction_hash_key unique (transaction_hash),
    constraint giveaway_claims_winner_id_fkey foreign key (winner_id) references public.giveaway_winners(id)
);

create table public.tst_admins (
    user_id uuid not null,
    created_at timestamp with time zone not null default now(),
    constraint tst_admins_pkey primary key (user_id),
    constraint tst_admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

alter table public.giveaway_entries enable row level security;
alter table public.giveaway_winners enable row level security;
alter table public.giveaway_claims enable row level security;
alter table public.tst_admins enable row level security;

alter table public.giveaway_entries owner to postgres;
alter table public.giveaway_winners owner to postgres;
alter table public.giveaway_claims owner to postgres;
alter table public.tst_admins owner to postgres;

CREATE OR REPLACE FUNCTION public.enforce_tst_eligibility()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    IF NEW.status = 'eligible' AND (
        NEW.x_liked_status <> 'verified'
        OR NEW.x_followed_status <> 'verified'
        OR NEW.x_reposted_status <> 'verified'
        OR NEW.x_wallet_commented_status <> 'verified'
        OR NEW.discord_joined_status <> 'verified'
    ) THEN
        RAISE EXCEPTION
            'A participant must have all five requirements verified before becoming eligible.';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_tst_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select exists (
            select 1
                    from public.tst_admins
                            where user_id = (select auth.uid())
                                );
                                $function$;

CREATE OR REPLACE FUNCTION public.get_tst_public_entries()
 RETURNS TABLE(participant_number bigint, wallet_display text, entry_status text, x_liked_status text, x_followed_status text, x_reposted_status text, x_wallet_commented_status text, discord_joined_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT
        ROW_NUMBER() OVER (ORDER BY e.submitted_at ASC, e.id ASC),
        LEFT(e.wallet_address, 4) || '...' || RIGHT(e.wallet_address, 4),
        e.status,
        e.x_liked_status,
        e.x_followed_status,
        e.x_reposted_status,
        e.x_wallet_commented_status,
        e.discord_joined_status
    FROM public.giveaway_entries e
    WHERE e.status IN ('pending', 'eligible')
    ORDER BY e.submitted_at ASC, e.id ASC
    LIMIT 50;
$function$;

CREATE OR REPLACE FUNCTION public.get_tst_public_winners()
 RETURNS TABLE(wallet_address text, allocation integer, announced_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
                select
                        e.wallet_address,
                                w.allocation,
                                        w.announced_at
                                            from public.giveaway_winners w
                                                join public.giveaway_entries e
                                                        on e.id = w.entry_id
                                                            where e.status = 'eligible'
                                                                order by w.announced_at asc;
                                                                $function$;

CREATE OR REPLACE FUNCTION public.check_founders50_rate_limit(p_ip_hash text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  recent_count bigint;
  daily_count bigint;
BEGIN
  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN false;
  END IF;

  -- Serialize checks for this IP hash.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_ip_hash, 0)
  );

  -- Remove expired records for this IP.
  DELETE FROM private.founders50_rate_limit_events
  WHERE ip_hash = p_ip_hash
    AND created_at < now() - interval '24 hours';

  SELECT
    count(*) FILTER (
      WHERE created_at >= now() - interval '15 minutes'
    ),
    count(*)
  INTO recent_count, daily_count
  FROM private.founders50_rate_limit_events
  WHERE ip_hash = p_ip_hash;

  IF recent_count >= 5 OR daily_count >= 30 THEN
    RETURN false;
  END IF;

  INSERT INTO private.founders50_rate_limit_events (ip_hash)
  VALUES (p_ip_hash);

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_tst_entry(p_wallet_address text, p_social_handle text, p_submission_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    new_entry_id uuid;
    clean_wallet text;
BEGIN
    clean_wallet := TRIM(p_wallet_address);

    IF clean_wallet IS NULL
       OR clean_wallet !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' THEN
        RAISE EXCEPTION 'Invalid Solana wallet address format';
    END IF;

    IF p_social_handle IS NULL
       OR TRIM(p_social_handle) = '' THEN
        RAISE EXCEPTION 'Social handle is required';
    END IF;

    INSERT INTO public.giveaway_entries (
        wallet_address,
        social_handle,
        submission_url,
        status
    )
    VALUES (
        clean_wallet,
        TRIM(p_social_handle),
        p_submission_url,
        'pending'
    )
    RETURNING id INTO new_entry_id;

    RETURN new_entry_id;
END;
$function$;

alter function public.enforce_tst_eligibility() owner to postgres;
alter function public.is_tst_admin() owner to postgres;
alter function public.get_tst_public_entries() owner to postgres;
alter function public.get_tst_public_winners() owner to postgres;
alter function public.check_founders50_rate_limit(text) owner to postgres;
alter function public.submit_tst_entry(text, text, text) owner to postgres;

create trigger enforce_tst_eligibility_trigger
    before insert or update of status, x_liked_status, x_followed_status, x_reposted_status, x_wallet_commented_status, discord_joined_status
    on public.giveaway_entries
    for each row
    execute function public.enforce_tst_eligibility();

create policy "TST admins manage entries"
    on public.giveaway_entries
    as permissive
    for all
    to authenticated
    using (is_tst_admin())
    with check (is_tst_admin());

create policy "TST admins manage winners"
    on public.giveaway_winners
    as permissive
    for all
    to authenticated
    using (is_tst_admin())
    with check (is_tst_admin());

create policy "TST admins manage claims"
    on public.giveaway_claims
    as permissive
    for all
    to authenticated
    using (is_tst_admin())
    with check (is_tst_admin());

-- Live object ACLs. Default privileges on public still grant anon all rights
-- on future tables and execute on future functions. These statements only
-- correct the objects created above. They do not change those defaults.
-- tst_admins has no anon or authenticated grant. It has row level security
-- and no policy.

revoke all on table public.giveaway_entries from public, anon, authenticated;
revoke all on table public.giveaway_winners from public, anon, authenticated;
revoke all on table public.giveaway_claims from public, anon, authenticated;
revoke all on table public.tst_admins from public, anon, authenticated;

grant all on table public.giveaway_entries to service_role;
grant select, insert, update, delete on table public.giveaway_entries to authenticated;

grant all on table public.giveaway_winners to service_role;
grant select, insert, update, delete on table public.giveaway_winners to authenticated;

grant all on table public.giveaway_claims to service_role;
grant select, insert, update, delete on table public.giveaway_claims to authenticated;

grant all on table public.tst_admins to service_role;

revoke all on function public.enforce_tst_eligibility() from public, anon, authenticated, service_role;
grant execute on function public.enforce_tst_eligibility() to public;
grant execute on function public.enforce_tst_eligibility() to anon, authenticated, service_role;

revoke all on function public.is_tst_admin() from public, anon, authenticated, service_role;
grant execute on function public.is_tst_admin() to authenticated, service_role;

revoke all on function public.get_tst_public_entries() from public, anon, authenticated, service_role;
grant execute on function public.get_tst_public_entries() to anon, authenticated, service_role;

revoke all on function public.get_tst_public_winners() from public, anon, authenticated, service_role;
grant execute on function public.get_tst_public_winners() to anon, authenticated, service_role;

revoke all on function public.check_founders50_rate_limit(text) from public, anon, authenticated, service_role;
grant execute on function public.check_founders50_rate_limit(text) to service_role;

revoke all on function public.submit_tst_entry(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.submit_tst_entry(text, text, text) to service_role;
