# Supabase

`migrations/20261217205739_baseline_public_schema.sql` is a snapshot of the live `public` schema: tables, row level security, policies, functions, and grants. It has no rows.

The Supabase CLI dump needs Docker or Podman to run `pg_dump`. Neither is installed here, so this file was read from the linked project with `supabase db query --remote --read-only` and reviewed before it was copied in.

Do not run `supabase db push` against production. Do not mark the baseline applied on the remote. That writes migration history and needs a separate yes.

`migrations/20261217223000_admin_boundary.sql` is a later, unapplied change. It adds the admin audit log, moves admin writes into `apply_tst_admin_entry`, shortens public winner addresses, and revokes browser table access. Do not apply it until `founders-50-admin` and the matching website are deployed in the same window. Applying it alone turns off the current admin screen.

`supabase/.temp/` is local link state. It stays untracked.

`public.check_founders50_rate_limit` reads and writes `private.founders50_rate_limit_events`. That private table is not in this snapshot. `tst_admins.user_id` references `auth.users`, which is also outside this file.
