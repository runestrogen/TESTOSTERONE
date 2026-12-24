# Supabase

`migrations/20261217205739_baseline_public_schema.sql` is a snapshot of the live `public` schema: tables, row level security, policies, functions, and grants. It has no rows.

The Supabase CLI dump needs Docker or Podman to run `pg_dump`. This baseline file was read from the linked project with `supabase db query --remote --read-only` and reviewed before it was copied in.

Do not run `supabase db push` against production. Do not mark the baseline applied on the remote. That writes migration history and needs a separate yes.

`migrations/20261217223000_admin_boundary.sql` is a later, unapplied additive change. It adds the admin audit log and `apply_tst_admin_entry`, and it leaves the live browser admin policies and table grants in place. `apply_tst_admin_entry` is executable by `authenticated` only. It reads `auth.uid()` and the verified JWT `aal` claim, and it requires `aal2` plus `tst_admins` membership. `founders-50-admin` still checks the user JWT and `aal2`, then calls that function with the user-scoped client so the database sees the same JWT. `service_role` cannot execute the admin function. The migration also replaces `enforce_tst_eligibility` with the four published checks: like, repost, wallet comment, and Discord. Follow remains a column and is no longer required.

`migrations/20261217224500_admin_lockdown.sql` is the later unapplied lockdown. It shortens public winner addresses, drops the browser admin policies, revokes browser table writes, and forces row level security. Apply it only after `founders-50-admin` is deployed and the live admin screen calls that function.

`migrations/20261218043000_ethereum_entry_address.sql` is also unapplied. It replaces `submit_tst_entry` so new rows require an Ethereum `0x` address with 40 hex characters, a 1 to 15 character X handle, and an optional https X or Twitter submission link. It keeps the four published eligibility checks and adds the Ethereum-address rule to that trigger. It also adds a case-insensitive wallet unique index and rejects a new or changed wallet outside that shape. EIP-55 stays in the edge functions. The public tracker function keeps the shortened `wallet_display` and omits a registration whose stored address is not Ethereum. An existing row is not rewritten. The eligible-address check allows that pending row to remain.

Do not apply these files with `supabase db push`. Deploy `founders-50-admin` first. Then apply the additive admin migration. The current admin screen can keep writing until lockdown. Verify the new admin path, then ship the intermediate website. Build it with `npm run build:intermediate`. That build keeps the live Solana registration form and sends every admin mutation through `founders-50-admin`. Its output is `website/dist-intermediate/`. The default `npm run build` still requires an Ethereum address, so that default build is not the intermediate site. Then apply lockdown. Lockdown leaves `service_role` insert on `giveaway_entries` so the live register function keeps working. The Ethereum migration revokes that insert. Deploy the register function that calls `submit_tst_entry` immediately afterward, then the Ethereum website. The admin function also requires an authenticator session (`aal2`), so TOTP must be enabled on the project first. Rolling the website back after lockdown does not restore browser admin writes. The production Worker config still serves `./dist`.

The unapplied register function reads at most 8192 request bytes before JSON parsing, including when `Content-Length` is missing. It rate-limits with the existing HMAC design and takes the client IP only from `cf-connecting-ip`. It does not use `x-forwarded-for`. Turnstile is verified server-side and the returned hostname must be `localhost` or `testosteronecoin.shop`. The token is not bound to the client IP.

`supabase/.temp/` is local link state. It stays untracked.

`public.check_founders50_rate_limit` reads and writes `private.founders50_rate_limit_events`. That private table is not in this snapshot. `tst_admins.user_id` references `auth.users`, which is also outside this file.
