# Security notes from the live public schema

Read on 17 December 2026 from the linked production catalog. This is a description of the current grants and of one anonymous probe. It does not mean the app is fully secure.

The anonymous probe used the local publishable key. No secret was printed. Authenticated non-admin access was not tested. There is no second account.

## giveaway_entries

Row level security is enabled and not forced. The only policy is `TST admins manage entries`, permissive, `for all`, `to authenticated`, using and with check `is_tst_admin()`.

| Role | Table rights | Row level security |
| --- | --- | --- |
| anon | none | does not bypass |
| authenticated | select, insert, update, delete | does not bypass; policy requires `is_tst_admin()` |
| service_role | all privileges, including truncate, references, trigger, and maintain | bypasses row level security |
| postgres | owner, all privileges | bypasses row level security |

Anonymous select, insert, update, and delete against `giveaway_entries` returned HTTP 401, Postgres `42501`, permission denied. No row was written.

`giveaway_winners` and `giveaway_claims` have the same role split and an admin-only policy. `tst_admins` grants all privileges to `service_role` only. It has row level security and no policy.

The live founders registration edge function uses the service role to call `check_founders50_rate_limit` and to insert into `giveaway_entries`. The unapplied register function calls `check_founders50_rate_limit` and `submit_tst_entry` instead of inserting the table directly. That unapplied function rejects a body over 8192 bytes before JSON parsing, including when `Content-Length` is missing. It reads the client IP from `cf-connecting-ip` only and ignores `x-forwarded-for`. Hosted delivery of `cf-connecting-ip` to this Edge Function has not been confirmed with a live request.

On the live database, browser admin writes are still direct table changes from an authenticated admin session. No audit log table exists in `public` yet. The branch `website/security-community` adds both, in code only. `migrations/20261217223000_admin_boundary.sql` has not been applied. The `founders-50-admin` edge function has not been deployed. Until lockdown, the live admin screen can still write `giveaway_entries` from the browser when the caller is in `tst_admins`.

The unapplied additive admin migration leaves `TST admins manage entries`, `TST admins manage winners`, and `TST admins manage claims` in place, so the current admin screen can keep writing while the new RPC is verified. `migrations/20261217224500_admin_lockdown.sql` later drops those policies. After lockdown, `anon` and `authenticated` have no table privileges and no permissive policy, so a later grant by itself does not restore browser writes. `service_role` loses `UPDATE` and `DELETE` on `giveaway_entries`, and loses all rights on winners and claims. It keeps `SELECT` and `INSERT` on `giveaway_entries` only until the Ethereum migration, because the live register function still inserts directly. It keeps `SELECT` on `tst_admins` for the membership check. The Ethereum migration then revokes the remaining `giveaway_entries` table rights from `service_role`. After that, registration uses `submit_tst_entry`, and admin changes use `apply_tst_admin_entry`. `service_role` still bypasses row level security, but it cannot write a table it has no grant on. Lockdown also revokes the broad default privileges for objects later created by `postgres`. None of that is live.

`enforce_tst_eligibility_trigger` runs before insert or update of `status` and the verification columns. On the live database it still rejects `status = 'eligible'` unless all five checks, including follow, are `verified`. The unapplied additive admin migration replaces that trigger with the four published checks: like, repost, wallet comment, and Discord. Follow remains a column and is no longer an eligibility requirement. The unapplied Ethereum migration keeps those four checks and also refuses `eligible` unless the stored address is Ethereum.

Default privileges on schema `public` still grant `anon`, `authenticated`, and `service_role` all rights on future tables and execute on future functions. The four existing tables have tighter grants than that default. This baseline does not change the defaults.

## get_tst_public_entries

Security definer, owner `postgres`, `search_path` empty. Execute is granted to `anon`, `authenticated`, and `service_role`.

The return columns are `participant_number`, `wallet_display`, `entry_status`, `x_liked_status`, `x_followed_status`, `x_reposted_status`, `x_wallet_commented_status`, and `discord_joined_status`. `wallet_display` is the first four and last four characters of `wallet_address`. The function reads rows whose status is `pending` or `eligible`, ordered by `submitted_at`, limited to 50.

The anonymous call returned HTTP 200 and one row. The keys were only those eight columns. `notes` and `wallet_address` were absent. `wallet_display` was the shortened form.

## is_tst_admin

Security definer, owner `postgres`. Execute is granted to `authenticated` and `service_role`. `anon` has no execute grant.

The anonymous call returned HTTP 401, Postgres `42501`, permission denied for function `is_tst_admin`.

## check_founders50_rate_limit

Security definer, owner `postgres`. Execute is granted to `service_role` only.

The anonymous call returned HTTP 401, Postgres `42501`, permission denied. The function did not run, so it did not write a rate-limit row.

The function body deletes, counts, and inserts `private.founders50_rate_limit_events`. That table has row level security, no policy, and owner privileges only. Schema `private` grants usage and create to `postgres` only. The private table is not in the public migration.

## Other public functions

`get_tst_public_winners` is executable by `anon`. On the live database it still returns `wallet_address`, `allocation`, and `announced_at`. The anonymous call on 17 December 2026 returned HTTP 200 and zero rows. The unapplied migration replaces that return column with `wallet_display` (first four and last four characters). The website does not call this function.

`submit_tst_entry` is executable by `service_role` only. It was not called. On the live database the function still rejects wallet text that does not match the Solana-shaped pattern `^[1-9A-HJ-NP-Za-km-z]{32,44}$`. `migrations/20261218043000_ethereum_entry_address.sql` is unapplied. It replaces that check with an Ethereum `0x` address of 40 hex characters, requires a 1 to 15 character X handle and an optional https X or Twitter submission link, keeps the four published eligibility checks, adds the Ethereum-address rule to that trigger, adds `giveaway_entries_wallet_identity_unique` on `lower(btrim(wallet_address))`, and adds a trigger that rejects a new or changed wallet outside that shape. EIP-55 stays in the edge functions, because this database has no keccak implementation. The same file keeps `wallet_display` as the first four and last four characters, and it omits a registration whose stored address is not Ethereum. Live production still returns the first four and last four characters, and it still lists the preserved row. An existing row is not rewritten. The eligible-address check allows that pending row to remain.

`enforce_tst_eligibility` is the trigger function. On the live database, execute is granted to `public` as well as `anon`, `authenticated`, and `service_role`. The unapplied migration leaves execute for `service_role`.

## Branch versus production

`website/security-community` moves admin list, create, update, and delete behind `founders-50-admin`. That function requires a user JWT for this project, checks `tst_admins`, requires authenticator assurance level `aal2`, and calls `apply_tst_admin_entry` with the signed-in user's client. The website blocks the admin form until the session reaches that level. TOTP has to be enabled in the Supabase project before this function is deployed, or admin actions fail closed. The function has not been deployed. The SQL function reads `auth.uid()` and the verified JWT `aal` claim, requires `aal2` and `tst_admins`, ignores caller-supplied user ids and assurance flags, validates the payload, and writes `admin_audit_log` in the same transaction. Execute is granted to `authenticated` only. `service_role` cannot call it. The log stores the admin user id, the action, the record id, and verification status with a shortened wallet. It does not store notes, a full wallet, a social handle, or an email. Client roles receive no privileges on the log. Update, delete, and truncate are rejected by trigger.

None of that is live until the additive migration is applied, the edge function is deployed, and lockdown later removes the browser writes. This file does not mean the production project has those controls.

## Still open

The live project still has browser admin writes, no audit log, no authenticator requirement, and the Solana-shaped entry check. Authenticated non-admin access was not tested: there is no second account. `postgres` and `service_role` have `rolbypassrls`, so forced row level security does not constrain them. A person with the service-role key can still write `giveaway_entries` directly on the live database, and can still insert directly after the unapplied admin migration because the live register function still inserts that way. After the unapplied Ethereum migration, `service_role` has no direct table rights on the giveaway tables. A leaked service-role key can still call `submit_tst_entry`. It cannot call `apply_tst_admin_entry`, because that function is granted to `authenticated` only and requires a user JWT with `aal2`. That key must stay off the website. A stolen `aal2` administrator session can still call the function. The table owner can still change data directly. A table owner can disable the append-only audit trigger. Security headers in `public/_headers` are not the same thing as these database controls, and they are not live until Worker `testosteronecoin` serves the new build. Do not apply lockdown before `founders-50-admin` and a website that calls it are live. The intermediate website is `npm run build:intermediate`. It keeps the live Solana registration form and uses `founders-50-admin` for admin mutations. Do not deploy the default security-branch website before the Ethereum registration cutover, because that default form requires an Ethereum address. Rolling the website back after lockdown does not restore browser admin writes.
