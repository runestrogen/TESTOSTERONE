import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const publishApp = readFileSync(
  "/home/rinnie/Projects/TESTOSTERONE $TST/TESTOSTERONE-publish/website/src/App.tsx",
  "utf8",
)
const securityApp = readFileSync(
  new URL("../../src/App.tsx", import.meta.url),
  "utf8",
)
const adminSql = readFileSync(
  new URL("../migrations/20261217223000_admin_boundary.sql", import.meta.url),
  "utf8",
)
const lockdownSql = readFileSync(
  new URL("../migrations/20261217224500_admin_lockdown.sql", import.meta.url),
  "utf8",
)
const ethereumSql = readFileSync(
  new URL("../migrations/20261218043000_ethereum_entry_address.sql", import.meta.url),
  "utf8",
)
const adminFn = readFileSync(
  new URL("../functions/founders-50-admin/index.ts", import.meta.url),
  "utf8",
)
const registerLive = readFileSync(
  "/home/rinnie/Projects/TESTOSTERONE $TST/TESTOSTERONE-publish/website/supabase/functions/founders-50-register/index.ts",
  "utf8",
)
const registerNext = readFileSync(
  new URL("../functions/founders-50-register/index.ts", import.meta.url),
  "utf8",
)

test("the live admin panel writes giveaway tables and does not call the admin function", () => {
  assert.match(publishApp, /\.from\('giveaway_entries'\)/)
  assert.match(publishApp, /rpc\('is_tst_admin'\)/)
  assert.equal(publishApp.includes("founders-50-admin"), false)
  assert.equal(publishApp.includes("apply_tst_admin_entry"), false)
})

test("the security admin panel calls founders-50-admin and does not write giveaway tables", () => {
  assert.match(securityApp, /functions\.invoke\(\s*'founders-50-admin'/)
  assert.equal(securityApp.includes(".from('giveaway_"), false)
  assert.equal(securityApp.includes("apply_tst_admin_entry"), false)
})

test("a compatible admin RPC cannot keep the live panel working", () => {
  assert.equal(publishApp.includes("apply_tst_admin_entry"), false)
  assert.match(publishApp, /\.from\('giveaway_entries'\)\s*\n\s*\.select\('\*'\)/)
  assert.match(publishApp, /\.from\('giveaway_entries'\)\s*\n\s*\.insert\(/)
  assert.match(publishApp, /\.from\('giveaway_entries'\)\s*\n\s*\.update\(/)
  assert.match(publishApp, /\.from\('giveaway_entries'\)\s*\n\s*\.delete\(/)
})

test("phase 1 SQL adds the new admin path without revoking live browser writes", () => {
  assert.match(adminSql, /create function public\.apply_tst_admin_entry/)
  assert.match(adminSql, /grant execute on function public\.apply_tst_admin_entry\(text, jsonb\) to authenticated/)
  assert.equal(adminSql.includes('drop policy if exists "TST admins manage entries"'), false)
  assert.equal(adminSql.includes("revoke all on table public.giveaway_entries"), false)
  assert.equal(adminSql.includes("force row level security"), true)
  assert.match(adminSql, /admin_audit_log force row level security/)
  assert.equal(adminSql.includes("alter table public.giveaway_entries force row level security"), false)
  assert.equal(adminSql.includes("drop function public.get_tst_public_winners()"), false)
})

test("lockdown SQL is the step that stops browser admin writes", () => {
  assert.match(lockdownSql, /drop policy if exists "TST admins manage entries"/)
  assert.match(lockdownSql, /revoke all on table public\.giveaway_entries from public, anon, authenticated, service_role/)
  assert.match(lockdownSql, /grant select, insert on table public\.giveaway_entries to service_role/)
  assert.match(lockdownSql, /alter table public\.giveaway_entries force row level security/)
  assert.equal(lockdownSql.includes("create function public.apply_tst_admin_entry"), false)
})

test("the admin function depends on the user-scoped RPC and fails closed without it", () => {
  assert.match(adminFn, /ctx\.supabase\.rpc\(\s*"apply_tst_admin_entry"/)
  assert.equal(adminFn.includes("ctx.supabaseAdmin.rpc"), false)
  assert.equal(adminFn.includes("service_role"), false)
})

test("live registration stays on the Solana form and direct service-role insert", () => {
  assert.match(publishApp, /SOLANA WALLET ADDRESS/)
  assert.match(publishApp, /functions\.invoke\('founders-50-register'/)
  assert.equal(publishApp.includes("toChecksumAddress"), false)
  assert.match(registerLive, /\.from\("giveaway_entries"\)|\.from\('giveaway_entries'\)/)
})

test("the security website cannot ship before the Ethereum registration cutover", () => {
  assert.match(securityApp, /toChecksumAddress\(walletAddress\)/)
  assert.match(securityApp, /ETHEREUM WALLET ADDRESS/)
  assert.match(securityApp, /Solana addresses are not accepted/)
  assert.match(registerNext, /submit_tst_entry/)
  assert.equal(registerNext.includes('.from("giveaway_entries")'), false)
})

test("lockdown leaves service-role insert so live registration can continue", () => {
  assert.match(lockdownSql, /grant select, insert on table public\.giveaway_entries to service_role/)
  assert.match(ethereumSql, /revoke all on table public\.giveaway_entries from service_role/)
})

test("neither transition file restores browser writes or grants the admin RPC to service_role", () => {
  for (const sql of [adminSql, lockdownSql]) {
    assert.equal(sql.includes("grant execute on function public.apply_tst_admin_entry(text, jsonb) to service_role"), false)
    assert.equal(/grant\s+select,\s*insert,\s*update,\s*delete\s+on\s+table\s+public\.giveaway_entries\s+to\s+authenticated/i.test(sql), false)
  }
})
