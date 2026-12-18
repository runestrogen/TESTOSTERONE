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

The founders registration edge function uses the service role to call `check_founders50_rate_limit` and to insert into `giveaway_entries`.

On the live database, browser admin writes are still direct table changes from an authenticated admin session. No audit log table exists in `public` yet. The branch `website/security-community` adds both, in code only. `migrations/20261217223000_admin_boundary.sql` has not been applied. The `founders-50-admin` edge function has not been deployed. Until those ship together, the live admin screen can still write `giveaway_entries` from the browser when the caller is in `tst_admins`.

That unapplied migration also drops `TST admins manage entries`, `TST admins manage winners`, and `TST admins manage claims`. After it is applied, `anon` and `authenticated` have no table privileges and no permissive policy, so a later grant by itself does not restore browser writes. `service_role` still bypasses row level security. The migration also revokes the broad default privileges for objects later created by `postgres`. None of that is live.

`enforce_tst_eligibility_trigger` runs before insert or update of `status` and the five verification columns. It rejects `status = 'eligible'` unless all five are `verified`.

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

`submit_tst_entry` is executable by `service_role` only. It was not called. The function rejects wallet text that does not match the Solana-shaped pattern `^[1-9A-HJ-NP-Za-km-z]{32,44}$`. That pattern is the published Founders 50 entry identifier. The terms say the Ethereum receiving address is collected later for distribution. This change does not alter the pattern.

`enforce_tst_eligibility` is the trigger function. On the live database, execute is granted to `public` as well as `anon`, `authenticated`, and `service_role`. The unapplied migration leaves execute for `service_role`.

## Branch versus production

`website/security-community` moves admin list, create, update, and delete behind `founders-50-admin`. That function requires a user JWT for this project, checks `tst_admins`, and calls `apply_tst_admin_entry`. The SQL function checks `tst_admins` again, validates the payload, and writes `admin_audit_log` in the same transaction. The log stores the admin user id, the action, the record id, and verification status with a shortened wallet. It does not store notes, a full wallet, a social handle, or an email. Client roles receive no privileges on the log. Update, delete, and truncate are rejected by trigger.

None of that is live until the migration is applied and the edge function is deployed. This file does not mean the production project has those controls.

## Still open

The live project still has browser admin writes and no audit log. Authenticated non-admin access was not tested: there is no second account. `postgres` and `service_role` have `rolbypassrls`, so forced row level security does not constrain them. A person with the service-role key can still write `giveaway_entries` directly. That key must stay off the website. The Solana entry-identifier check is unchanged on purpose. Security headers in `public/_headers` are not the same thing as these database controls, and they are not live until Cloudflare Pages serves the new build.
