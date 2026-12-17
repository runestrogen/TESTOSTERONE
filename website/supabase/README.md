# Supabase

`migrations/20261217205739_baseline_public_schema.sql` is a snapshot of the live `public` schema: tables, row level security, policies, functions, and grants. It has no rows.

The Supabase CLI dump needs Docker or Podman to run `pg_dump`. Neither is installed here, so this file was read from the linked project with `supabase db query --remote --read-only` and reviewed before it was copied in.

Do not run `supabase db push` with this file against production. Do not mark the baseline applied on the remote. That writes migration history and needs a separate yes.

`supabase/.temp/` is local link state. It stays untracked.

`public.check_founders50_rate_limit` reads and writes `private.founders50_rate_limit_events`. That private table is not in this snapshot. `tst_admins.user_id` references `auth.users`, which is also outside this file.
