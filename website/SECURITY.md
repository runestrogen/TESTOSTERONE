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

Browser admin writes are still direct table changes from an authenticated admin session. No audit log table exists in `public`. Both of those are still open.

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

`get_tst_public_winners` is executable by `anon` and returns `wallet_address`, `allocation`, and `announced_at`. The anonymous call returned HTTP 200 and zero rows.

`submit_tst_entry` is executable by `service_role` only. It was not called. The function rejects wallet text that does not match the Solana-shaped pattern `^[1-9A-HJ-NP-Za-km-z]{32,44}$`. TST is an Ethereum ERC-20. This baseline does not change that check.

`enforce_tst_eligibility` is the trigger function. Execute is granted to `public` as well as `anon`, `authenticated`, and `service_role`.

## Still open

Browser admin writes and the missing audit log are still open. The Solana-shaped wallet check, the lack of security headers, and the client-side admin screen are also unchanged. A non-admin authenticated session was not tested.
