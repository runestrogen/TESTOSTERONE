// Disposable migration check. Uses fixture rows only.
// Does not connect to the hosted project and does not read production data.
//
// Run from a directory that can resolve @electric-sql/pglite:
//   node website/supabase/tests/verify-migrations.mjs

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { PGlite } from "@electric-sql/pglite"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations")

const baseline = readFileSync(join(root, "20261217205739_baseline_public_schema.sql"), "utf8")
const admin = readFileSync(join(root, "20261217223000_admin_boundary.sql"), "utf8")
const lockdown = readFileSync(join(root, "20261217224500_admin_lockdown.sql"), "utf8")
const ethereum = readFileSync(join(root, "20261218043000_ethereum_entry_address.sql"), "utf8")

function sha256(text) {
  return createHash("sha256").update(text).digest("hex")
}

console.log("SQL baseline", sha256(baseline))
console.log("SQL admin", sha256(admin))
console.log("SQL lockdown", sha256(lockdown))
console.log("SQL ethereum", sha256(ethereum))

const LEGACY = "11111111111111111111111111111111"
const LEGACY_NOTE = "PRIVATE-NOTE-FIXTURE"
const LEGACY_HANDLE = "privatehandle"
const MIXED = "0xAbCdEf0000000000000000000000000000000001"
const MIXED_LOWER = "0xabcdef0000000000000000000000000000000001"
const UPPER = "0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"
const CHECKSUM = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"
const ADMIN_WALLET = "0x1111111111111111111111111111111111111111"
const CORRECTED = "0x2222222222222222222222222222222222222222"
const DELETE_WALLET = "0x3333333333333333333333333333333333333333"
const ADMIN_ID = "11111111-1111-4111-8111-111111111111"
const OTHER_ID = "22222222-2222-4222-8222-222222222222"
const NEW_SOLANA = "11111111111111111111111111111112"

const results = []

function record(name, ok, detail = "") {
  results.push({ name, ok })
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`)
}

function shorten(address) {
  return `${address.slice(0, 4)}...${address.slice(-4)}`
}

async function expectError(name, fn, pattern) {
  try {
    await fn()
    record(name, false, "expected an error")
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0]
    record(name, pattern.test(message), message)
  }
}

const db = new PGlite()

await db.exec(`
  create schema if not exists auth;
  create schema if not exists private;
  create table if not exists auth.users (
    id uuid primary key
  );
  create table if not exists private.founders50_rate_limit_events (
    ip_hash text not null,
    created_at timestamptz not null default now()
  );
  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin nosuperuser nobypassrls;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin nosuperuser nobypassrls;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin nosuperuser bypassrls;
    end if;
  end
  $$;
  grant usage on schema public to anon, authenticated, service_role;
  create or replace function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
      nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
    );
  $$;
  create or replace function auth.jwt()
  returns jsonb
  language sql
  stable
  as $$
    select coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb,
      '{}'::jsonb
    );
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant execute on function auth.jwt() to anon, authenticated, service_role;
`)

async function apply(name, sql) {
  try {
    await db.exec(sql)
    record(`apply ${name}`, true)
  } catch (error) {
    record(`apply ${name}`, false, String(error?.message ?? error).split("\n")[0])
    throw error
  }
}

async function asRole(role, fn) {
  await db.query(`set role ${role}`)
  try {
    return await fn()
  } finally {
    await db.query("reset role")
  }
}

async function setJwtClaims(userId, aal) {
  const claims = userId
    ? JSON.stringify({ sub: userId, role: "authenticated", aal })
    : "{}"
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ""])
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims])
}

async function adminCall(adminId, action, payload, aal = "aal2") {
  await setJwtClaims(adminId, aal)
  const result = await asRole("authenticated", () =>
    db.query(
      `select public.apply_tst_admin_entry($1, $2::jsonb) as result`,
      [action, JSON.stringify(payload)],
    ),
  )
  return result.rows[0]?.result
}

await apply("baseline", baseline)

await db.query(
  `insert into public.giveaway_entries
     (wallet_address, social_handle, notes, status)
   values ($1, $2, $3, 'pending')`,
  [LEGACY, LEGACY_HANDLE, LEGACY_NOTE],
)
record("fixture inserted before later migrations", true)

await apply("admin boundary", admin)

await db.query(`insert into auth.users (id) values ($1::uuid), ($2::uuid)`, [
  ADMIN_ID,
  OTHER_ID,
])
await db.query(`insert into public.tst_admins (user_id) values ($1::uuid)`, [ADMIN_ID])

const phase1Policies = await db.query(`
  select polname
  from pg_policy
  where polname in (
    'TST admins manage entries',
    'TST admins manage winners',
    'TST admins manage claims'
  )
  order by 1
`)
record(
  "phase 1 keeps the live admin policies",
  phase1Policies.rows.length === 3,
  phase1Policies.rows.map((row) => row.polname).join(","),
)

const phase1Grants = await db.query(`
  select
    has_table_privilege('authenticated', 'public.giveaway_entries', 'select') as auth_select,
    has_table_privilege('authenticated', 'public.giveaway_entries', 'insert') as auth_insert,
    has_table_privilege('authenticated', 'public.giveaway_entries', 'update') as auth_update,
    has_table_privilege('authenticated', 'public.giveaway_entries', 'delete') as auth_delete,
    has_table_privilege('service_role', 'public.giveaway_entries', 'insert') as service_insert,
    has_table_privilege('service_role', 'public.giveaway_entries', 'update') as service_update
`)
record(
  "phase 1 keeps browser admin grants and live register insert",
  phase1Grants.rows[0]?.auth_select === true &&
    phase1Grants.rows[0]?.auth_insert === true &&
    phase1Grants.rows[0]?.auth_update === true &&
    phase1Grants.rows[0]?.auth_delete === true &&
    phase1Grants.rows[0]?.service_insert === true &&
    phase1Grants.rows[0]?.service_update === true,
)

await setJwtClaims(ADMIN_ID, "aal1")
const oldPanelRows = await asRole("authenticated", () =>
  db.query(`select id from public.giveaway_entries where wallet_address = $1`, [LEGACY]),
)
record(
  "current admin panel can still read giveaway_entries after phase 1",
  oldPanelRows.rows.length === 1,
)

const oldPanelSolana = await asRole("authenticated", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'oldpanel', 'pending')
     returning id`,
    ["OldPanelFixtureWallet0000000000000000000001"],
  ),
)
const oldPanelSolanaId = oldPanelSolana.rows[0]?.id
await asRole("authenticated", () =>
  db.query(`update public.giveaway_entries set notes = 'old-panel' where id = $1`, [
    oldPanelSolanaId,
  ]),
)
const oldPanelNote = await db.query(
  `select notes from public.giveaway_entries where id = $1`,
  [oldPanelSolanaId],
)
record(
  "current admin panel can still insert and update after phase 1",
  typeof oldPanelSolanaId === "string" && oldPanelNote.rows[0]?.notes === "old-panel",
)
await expectError(
  "phase 1 trigger blocks the old panel from deleting a non-Ethereum registration",
  () =>
    asRole("authenticated", () =>
      db.query(`delete from public.giveaway_entries where id = $1`, [oldPanelSolanaId]),
    ),
  /wallet correction required/i,
)

const oldPanelEth = await asRole("authenticated", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'oldpaneleth', 'pending')
     returning id`,
    ["0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
  ),
)
const oldPanelEthId = oldPanelEth.rows[0]?.id
await asRole("authenticated", () =>
  db.query(`delete from public.giveaway_entries where id = $1`, [oldPanelEthId]),
)
const oldPanelEthGone = await db.query(
  `select id from public.giveaway_entries where id = $1`,
  [oldPanelEthId],
)
record(
  "current admin panel can still delete an Ethereum fixture after phase 1",
  typeof oldPanelEthId === "string" && oldPanelEthGone.rows.length === 0,
)


await setJwtClaims(OTHER_ID, "aal1")
const nonAdminPhase1 = await asRole("authenticated", () =>
  db.query(`select id from public.giveaway_entries`),
)
record(
  "authenticated non-admin still sees no giveaway rows after phase 1",
  nonAdminPhase1.rows.length === 0,
)
await expectError(
  "authenticated non-admin still cannot insert after phase 1",
  () =>
    asRole("authenticated", () =>
      db.query(
        `insert into public.giveaway_entries (wallet_address, social_handle, status)
         values ($1, 'nope', 'pending')`,
        ["NonAdminFixtureWallet000000000000000000001"],
      ),
    ),
  /row-level security|permission denied/i,
)

const phase1List = await adminCall(ADMIN_ID, "list", {})
record(
  "new admin RPC works while the old panel grants remain",
  phase1List?.ok === true && Array.isArray(phase1List?.entries),
  phase1List?.code ?? "listed",
)
const phase1Aal1 = await adminCall(ADMIN_ID, "list", {}, "aal1")
record(
  "new admin RPC still requires aal2 during coexistence",
  phase1Aal1?.ok === false && phase1Aal1?.code === "mfa",
  phase1Aal1?.code ?? "no result",
)
await expectError(
  "service_role cannot call the new admin RPC during coexistence",
  () =>
    asRole("service_role", () =>
      db.query(`select public.apply_tst_admin_entry('list', '{}'::jsonb)`),
    ),
  /permission denied/i,
)

await expectError(
  "phase 1 trigger blocks deleting the preserved non-Ethereum registration",
  () =>
    db.query(`delete from public.giveaway_entries where wallet_address = $1`, [LEGACY]),
  /wallet correction required/i,
)

await asRole("service_role", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'v5fixture', 'pending')`,
    ["FixtureV5InsertRow00000000000000000000000001"],
  ),
)
record("version-5-style service_role insert works after phase 1", true)

await asRole("service_role", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'v5solana', 'pending')`,
    ["7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDpvcMwJeK"],
  ),
)
record("register v5 Solana address insert works after phase 1", true)

await apply("admin lockdown", lockdown)

await asRole("service_role", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'v5afterlock', 'pending')`,
    ["FixtureV5InsertRow00000000000000000000000002"],
  ),
)
record("version-5-style service_role insert still works after lockdown", true)

await asRole("service_role", () =>
  db.query(
    `insert into public.giveaway_entries (wallet_address, social_handle, status)
     values ($1, 'v5solanalock', 'pending')`,
    ["8EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDpvcMwJeK"],
  ),
)
record("register v5 Solana address insert still works after lockdown", true)

await expectError(
  "service_role cannot update giveaway_entries after lockdown",
  () =>
    asRole("service_role", () =>
      db.query(`update public.giveaway_entries set notes = 'bypass'`),
    ),
  /permission denied/i,
)
await setJwtClaims(ADMIN_ID, "aal2")
await expectError(
  "authenticated administrator cannot write giveaway_entries after lockdown",
  () =>
    asRole("authenticated", () =>
      db.query(`update public.giveaway_entries set notes = 'nope'`),
    ),
  /permission denied/i,
)
const lockdownPolicies = await db.query(`
  select polname
  from pg_policy
  where polname like 'TST admins manage%'
`)
record(
  "lockdown drops the browser admin policies",
  lockdownPolicies.rows.length === 0,
)

const gapCreate = await adminCall(ADMIN_ID, "create", {
  walletAddress: ADMIN_WALLET,
  socialHandle: "gapadmin",
})
record(
  "admin create works after lockdown and before Ethereum migration",
  gapCreate?.ok === true && typeof gapCreate?.entryId === "string",
  gapCreate?.code ?? "created",
)

const gapEligible = await adminCall(ADMIN_ID, "update", {
  entryId: gapCreate.entryId,
  status: "eligible",
  x_liked_status: "verified",
  x_reposted_status: "verified",
  x_wallet_commented_status: "verified",
  discord_joined_status: "verified",
})
const gapRow = await db.query(
  `select status, x_followed_status from public.giveaway_entries where id = $1`,
  [gapCreate.entryId],
)
record(
  "four published checks can mark an Ethereum row eligible before the Ethereum migration",
  gapEligible?.ok === true &&
    gapRow.rows[0]?.status === "eligible" &&
    gapRow.rows[0]?.x_followed_status === "pending",
  gapEligible?.code ?? "eligible",
)

await db.query(`delete from public.giveaway_entries where id = $1`, [gapCreate.entryId])

await apply("ethereum entry address", ethereum)

const preserved = await db.query(
  `select id, wallet_address, social_handle, notes, status, ethereum_wallet
   from public.giveaway_entries
   where wallet_address = $1`,
  [LEGACY],
)
const legacyId = preserved.rows[0]?.id
record(
  "existing invalid registration preserved and still pending",
  preserved.rows.length === 1 &&
    preserved.rows[0].social_handle === LEGACY_HANDLE &&
    preserved.rows[0].notes === LEGACY_NOTE &&
    preserved.rows[0].status === "pending" &&
    preserved.rows[0].ethereum_wallet === false,
)

await expectError(
  "invalid ethereum address rejected on insert",
  () =>
    db.query(
      `insert into public.giveaway_entries (wallet_address, social_handle, status)
       values ($1, 'fixture', 'pending')`,
      [NEW_SOLANA],
    ),
  /Invalid Ethereum wallet address format/,
)

await expectError(
  "submit_tst_entry rejects a short address",
  () => db.query(`select public.submit_tst_entry($1, 'fixture', null)`, ["0x1234"]),
  /Invalid Ethereum wallet address format/,
)

await expectError(
  "submit_tst_entry rejects a solana address",
  () => db.query(`select public.submit_tst_entry($1, 'fixture', null)`, [NEW_SOLANA]),
  /Invalid Ethereum wallet address format/,
)

const submitted = await asRole("service_role", () =>
  db.query(`select public.submit_tst_entry($1, 'fixture_ok', null) as id`, [MIXED]),
)
record("valid ethereum registration accepted", typeof submitted.rows[0]?.id === "string")

const stored = await db.query(
  `select wallet_address from public.giveaway_entries where id = $1`,
  [submitted.rows[0].id],
)
record(
  "valid ethereum address stored unchanged",
  stored.rows[0]?.wallet_address === MIXED,
)

const spacedHandle = await asRole("service_role", () =>
  db.query(
    `select public.submit_tst_entry($1, $2, $3) as id`,
    [UPPER, "  @Fixture_User  ", "  https://x.com/TST_COINS/status/1  "],
  ),
)
const spacedStored = await db.query(
  `select social_handle, submission_url from public.giveaway_entries where id = $1`,
  [spacedHandle.rows[0]?.id],
)
record(
  "registration trims handle, strips a leading at-sign, and trims the submission link",
  spacedStored.rows[0]?.social_handle === "Fixture_User" &&
    spacedStored.rows[0]?.submission_url === "https://x.com/TST_COINS/status/1",
)

await expectError(
  "registration rejects an empty handle",
  () => db.query(`select public.submit_tst_entry($1, '   ', null)`, [CHECKSUM]),
  /Invalid social handle/,
)
await expectError(
  "registration rejects a handle longer than 15 characters",
  () => db.query(`select public.submit_tst_entry($1, 'abcdefghijklmnop', null)`, [CHECKSUM]),
  /Invalid social handle/,
)
await expectError(
  "registration rejects a handle with a hyphen",
  () => db.query(`select public.submit_tst_entry($1, 'bad-handle', null)`, [CHECKSUM]),
  /Invalid social handle/,
)
await expectError(
  "registration rejects a handle with an interior space",
  () => db.query(`select public.submit_tst_entry($1, 'bad handle', null)`, [CHECKSUM]),
  /Invalid social handle/,
)
await expectError(
  "registration rejects an http submission link",
  () =>
    db.query(
      `select public.submit_tst_entry($1, 'fixture', 'http://x.com/TST_COINS/status/1')`,
      [CHECKSUM],
    ),
  /Invalid submission URL/,
)
await expectError(
  "registration rejects a non-X submission link",
  () =>
    db.query(
      `select public.submit_tst_entry($1, 'fixture', 'https://example.com/post')`,
      [CHECKSUM],
    ),
  /Invalid submission URL/,
)
await expectError(
  "table owner insert rejects an invalid handle",
  () =>
    db.query(
      `insert into public.giveaway_entries (wallet_address, social_handle, status)
       values ($1, 'bad-handle', 'pending')`,
      [CHECKSUM],
    ),
  /Invalid social handle/,
)

await expectError(
  "case-insensitive duplicate rejected",
  () =>
    db.query(
      `insert into public.giveaway_entries (wallet_address, social_handle, status)
       values ($1, 'fixture', 'pending')`,
      [MIXED_LOWER],
    ),
  /duplicate key|wallet_identity_unique|unique/i,
)

await db.query(
  `insert into public.giveaway_entries (wallet_address, social_handle, status) values ($1, 'upperfix', 'pending')`,
  [CHECKSUM],
)
await db.query(
  `insert into public.giveaway_entries (wallet_address, social_handle, status)
   values ($1, 'deleteme', 'pending')`,
  [DELETE_WALLET],
)

const eligibleAttempt = await adminCall(ADMIN_ID, "update", {
  entryId: legacyId,
  status: "eligible",
  x_liked_status: "verified",
  x_reposted_status: "verified",
  x_wallet_commented_status: "verified",
  discord_joined_status: "verified",
})
record(
  "direct eligibility call on the invalid registration is refused",
  eligibleAttempt?.ok === false && eligibleAttempt?.code === "wallet_correction",
  eligibleAttempt?.code ?? "no result",
)

const rejectAttempt = await adminCall(ADMIN_ID, "update", {
  entryId: legacyId,
  status: "rejected",
})
record(
  "direct status change on the invalid registration is refused",
  rejectAttempt?.ok === false && rejectAttempt?.code === "wallet_correction",
  rejectAttempt?.code ?? "no result",
)

const deleteAttempt = await adminCall(ADMIN_ID, "delete", { entryId: legacyId })
record(
  "direct delete call on the invalid registration is refused",
  deleteAttempt?.ok === false && deleteAttempt?.code === "wallet_correction",
  deleteAttempt?.code ?? "no result",
)

await expectError(
  "direct table eligibility update is refused",
  () =>
    db.query(
      `update public.giveaway_entries
       set status = 'eligible',
           x_liked_status = 'verified',
           x_reposted_status = 'verified',
           x_wallet_commented_status = 'verified',
           discord_joined_status = 'verified'
       where id = $1`,
      [legacyId],
    ),
  /wallet correction required/i,
)

await expectError(
  "direct table status change of the invalid registration is refused",
  () =>
    db.query(
      `update public.giveaway_entries set status = 'rejected' where id = $1`,
      [legacyId],
    ),
  /wallet correction required/i,
)

await expectError(
  "direct table delete of the invalid registration is refused",
  () =>
    db.query(`delete from public.giveaway_entries where id = $1`, [legacyId]),
  /wallet correction required/i,
)

const stillPending = await db.query(
  `select status, wallet_address, notes from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "invalid registration remains pending after refused calls",
  stillPending.rows.length === 1 &&
    stillPending.rows[0].status === "pending" &&
    stillPending.rows[0].wallet_address === LEGACY,
)

const auditsBeforeActions = await db.query(
  `select count(*)::int as n from public.admin_audit_log`,
)
const listed = await adminCall(ADMIN_ID, "list", {})
const listedRow = Array.isArray(listed?.entries)
  ? listed.entries.find((entry) => entry.id === legacyId)
  : null
record(
  "list returns the preserved invalid registration",
  listed?.ok === true &&
    listedRow?.status === "pending" &&
    listedRow?.wallet_correction_required === true &&
    listedRow?.wallet_address === LEGACY,
)

const notesUpdate = await adminCall(ADMIN_ID, "update", {
  entryId: legacyId,
  notes: "reviewed fixture note",
})
const afterNotes = await db.query(
  `select status, wallet_address, notes from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "notes can be updated while the invalid wallet stays pending",
  notesUpdate?.ok === true &&
    afterNotes.rows[0]?.status === "pending" &&
    afterNotes.rows[0]?.wallet_address === LEGACY &&
    afterNotes.rows[0]?.notes === "reviewed fixture note",
  notesUpdate?.code ?? "updated",
)

const checksUpdate = await adminCall(ADMIN_ID, "update", {
  entryId: legacyId,
  x_liked_status: "verified",
})
const afterChecks = await db.query(
  `select status, wallet_address, x_liked_status from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "a verification change does not make the invalid registration eligible",
  checksUpdate?.ok === true &&
    afterChecks.rows[0]?.status === "pending" &&
    afterChecks.rows[0]?.wallet_address === LEGACY &&
    afterChecks.rows[0]?.x_liked_status === "verified",
  checksUpdate?.code ?? "updated",
)

const badCorrection = await adminCall(ADMIN_ID, "correct_wallet", {
  entryId: legacyId,
  walletAddress: NEW_SOLANA,
})
const afterBadCorrection = await db.query(
  `select status, wallet_address, notes from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "failed wallet correction leaves the invalid registration unchanged",
  badCorrection?.ok === false &&
    badCorrection?.code === "invalid" &&
    afterBadCorrection.rows[0]?.status === "pending" &&
    afterBadCorrection.rows[0]?.wallet_address === LEGACY &&
    afterBadCorrection.rows[0]?.notes === "reviewed fixture note",
  badCorrection?.code ?? "no result",
)

const auditsAfterFailures = await db.query(
  `select action, count(*)::int as n
   from public.admin_audit_log
   group by action
   order by action`,
)
const auditCounts = Object.fromEntries(
  auditsAfterFailures.rows.map((row) => [row.action, row.n]),
)
record(
  "failed delete, status, and correction calls wrote no audit row",
  Number(auditsBeforeActions.rows[0].n) === 3 &&
    auditCounts["entry.delete"] === undefined &&
    auditCounts["entry.correct_wallet"] === undefined &&
    auditCounts["entry.create"] === 1 &&
    auditCounts["entry.update"] === 3 &&
    auditCounts["entry.list"] === 2,
  JSON.stringify(auditCounts),
)

const publicBeforeCorrection = await asRole("anon", () =>
  db.query(`select wallet_display from public.get_tst_public_entries()`),
)
const publicBeforeJson = JSON.stringify(publicBeforeCorrection.rows)
const validBefore = await db.query(
  `select wallet_address
   from public.giveaway_entries
   where status in ('pending', 'eligible')
     and btrim(wallet_address) ~ '^0x[0-9a-fA-F]{40}$'
   order by submitted_at asc, id asc`,
)
const expectedBefore = validBefore.rows.map((row) => shorten(row.wallet_address))
const shownBefore = publicBeforeCorrection.rows.map((row) => row.wallet_display)
record(
  "public tracker excludes the invalid registration before correction",
  !publicBeforeJson.includes(LEGACY) &&
    !shownBefore.includes(shorten(LEGACY)) &&
    JSON.stringify(shownBefore) === JSON.stringify(expectedBefore) &&
    shownBefore.every((value) => value.length === 11 && value.includes("...")),
  `rows=${shownBefore.length}`,
)

const corrected = await adminCall(ADMIN_ID, "correct_wallet", {
  entryId: legacyId,
  walletAddress: CORRECTED,
})
const afterCorrection = await db.query(
  `select status, wallet_address, notes, social_handle
   from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "wallet correction keeps the registration pending",
  corrected?.ok === true &&
    afterCorrection.rows[0]?.status === "pending" &&
    afterCorrection.rows[0]?.wallet_address === CORRECTED &&
    afterCorrection.rows[0]?.notes === "reviewed fixture note" &&
    afterCorrection.rows[0]?.social_handle === LEGACY_HANDLE,
  corrected?.code ?? "corrected",
)

const countBefore = await db.query(`select count(*)::int as n from public.giveaway_entries`)
const publicRows = await asRole("anon", () =>
  db.query(`select * from public.get_tst_public_entries()`),
)
const countAfter = await db.query(`select count(*)::int as n from public.giveaway_entries`)
const publicJson = JSON.stringify(publicRows.rows)
const fields = publicRows.fields.map((field) => field.name)
record(
  "public tracker stays read-only",
  countBefore.rows[0].n === countAfter.rows[0].n,
)
record(
  "public tracker columns omit the raw address",
  JSON.stringify(fields) ===
    JSON.stringify([
      "participant_number",
      "wallet_display",
      "entry_status",
      "x_liked_status",
      "x_followed_status",
      "x_reposted_status",
      "x_wallet_commented_status",
      "discord_joined_status",
    ]),
  fields.join(","),
)

const fullAddresses = [MIXED, MIXED_LOWER, UPPER, CHECKSUM, CORRECTED, DELETE_WALLET, LEGACY]
const leaked = fullAddresses.filter((address) => publicJson.includes(address))
record(
  "public tracker does not return a full wallet address",
  leaked.length === 0 && !publicJson.includes(LEGACY),
  leaked.length === 0 ? "no full address" : "full address present",
)
const validAfter = await db.query(
  `select wallet_address
   from public.giveaway_entries
   where status in ('pending', 'eligible')
     and btrim(wallet_address) ~ '^0x[0-9a-fA-F]{40}$'
   order by submitted_at asc, id asc`,
)
record(
  "public tracker returns the shortened form of every valid ethereum entry",
  JSON.stringify(publicRows.rows.map((row) => row.wallet_display)) ===
    JSON.stringify(validAfter.rows.map((row) => shorten(row.wallet_address))) &&
    publicRows.rows.every(
      (row) =>
        typeof row.wallet_display === "string" &&
        row.wallet_display.length === 11 &&
        row.wallet_display.includes("..."),
    ) &&
    !publicJson.includes(LEGACY),
  `rows=${publicRows.rows.length}`,
)
record(
  "public tracker omits notes and handles",
  !publicJson.includes(LEGACY_NOTE) &&
    !publicJson.includes(LEGACY_HANDLE) &&
    !publicJson.includes("fixture_ok") &&
    !publicJson.includes("deleteme"),
)

await db.query(
  `select set_config('request.jwt.claim.sub', $1, false)`,
  [OTHER_ID],
)
const nonAdminFlag = await asRole("authenticated", () =>
  db.query(`select public.is_tst_admin() as admin`),
)
record(
  "authenticated non-admin is not an administrator",
  nonAdminFlag.rows[0]?.admin === false,
)

await expectError(
  "authenticated non-admin cannot read giveaway_entries",
  () =>
    asRole("authenticated", () =>
      db.query(`select wallet_address from public.giveaway_entries`),
    ),
  /permission denied/i,
)
await expectError(
  "authenticated non-admin cannot insert giveaway_entries",
  () =>
    asRole("authenticated", () =>
      db.query(`insert into public.giveaway_entries (wallet_address) values ($1)`, [
        ADMIN_WALLET,
      ]),
    ),
  /permission denied/i,
)
await expectError(
  "authenticated non-admin cannot update giveaway_entries",
  () =>
    asRole("authenticated", () =>
      db.query(`update public.giveaway_entries set status = 'rejected'`),
    ),
  /permission denied/i,
)
await expectError(
  "authenticated non-admin cannot delete giveaway_entries",
  () => asRole("authenticated", () => db.query(`delete from public.giveaway_entries`)),
  /permission denied/i,
)
await setJwtClaims(OTHER_ID, "aal2")
const nonAdminRpc = await asRole("authenticated", () =>
  db.query(`select public.apply_tst_admin_entry('list', '{}'::jsonb) as result`),
)
record(
  "authenticated non-admin cannot perform an admin action",
  nonAdminRpc.rows[0]?.result?.ok === false &&
    nonAdminRpc.rows[0]?.result?.code === "forbidden",
  nonAdminRpc.rows[0]?.result?.code ?? "no result",
)

await setJwtClaims(ADMIN_ID, "aal1")
const aal1Rpc = await asRole("authenticated", () =>
  db.query(`select public.apply_tst_admin_entry('list', '{}'::jsonb) as result`),
)
record(
  "aal1 administrator cannot perform an admin action",
  aal1Rpc.rows[0]?.result?.ok === false && aal1Rpc.rows[0]?.result?.code === "mfa",
  aal1Rpc.rows[0]?.result?.code ?? "no result",
)

await setJwtClaims(OTHER_ID, "aal2")
const impersonation = await asRole("authenticated", () =>
  db.query(
    `select public.apply_tst_admin_entry('create', $1::jsonb) as result`,
    [
      JSON.stringify({
        walletAddress: ADMIN_WALLET,
        socialHandle: "imposter",
        adminUserId: ADMIN_ID,
        p_admin_user_id: ADMIN_ID,
        user_id: ADMIN_ID,
      }),
    ],
  ),
)
record(
  "caller-supplied user ids cannot impersonate an administrator",
  impersonation.rows[0]?.result?.ok === false &&
    impersonation.rows[0]?.result?.code === "forbidden",
  impersonation.rows[0]?.result?.code ?? "no result",
)

await setJwtClaims(ADMIN_ID, "aal1")
const forgedAal = await asRole("authenticated", () =>
  db.query(
    `select public.apply_tst_admin_entry('list', $1::jsonb) as result`,
    [JSON.stringify({ aal: "aal2", aal2: true })],
  ),
)
record(
  "caller-supplied AAL claims cannot bypass verification",
  forgedAal.rows[0]?.result?.ok === false && forgedAal.rows[0]?.result?.code === "mfa",
  forgedAal.rows[0]?.result?.code ?? "no result",
)

await setJwtClaims(ADMIN_ID, "aal2")
await expectError(
  "service_role cannot call apply_tst_admin_entry even with administrator claims set",
  () =>
    asRole("service_role", () =>
      db.query(`select public.apply_tst_admin_entry('list', '{}'::jsonb)`),
    ),
  /permission denied/i,
)
await expectError(
  "authenticated administrator cannot write giveaway_entries",
  () =>
    asRole("authenticated", () =>
      db.query(`update public.giveaway_entries set notes = 'nope'`),
    ),
  /permission denied/i,
)
await expectError(
  "anon cannot read giveaway_entries",
  () => asRole("anon", () => db.query(`select wallet_address from public.giveaway_entries`)),
  /permission denied/i,
)
await expectError(
  "anon cannot call apply_tst_admin_entry",
  () =>
    asRole("anon", () =>
      db.query(`select public.apply_tst_admin_entry('list', '{}'::jsonb)`),
    ),
  /permission denied/i,
)
await expectError(
  "anon cannot read admin_audit_log",
  () => asRole("anon", () => db.query(`select id from public.admin_audit_log`)),
  /permission denied/i,
)
await expectError(
  "authenticated non-admin cannot read admin_audit_log",
  () =>
    asRole("authenticated", () => db.query(`select id from public.admin_audit_log`)),
  /permission denied/i,
)
await expectError(
  "authenticated administrator cannot read admin_audit_log",
  () =>
    asRole("authenticated", () => db.query(`select id from public.admin_audit_log`)),
  /permission denied/i,
)
await expectError(
  "service_role cannot read admin_audit_log directly",
  () =>
    asRole("service_role", () => db.query(`select id from public.admin_audit_log`)),
  /permission denied/i,
)
await expectError(
  "service_role cannot insert admin_audit_log directly",
  () =>
    asRole("service_role", () =>
      db.query(
        `insert into public.admin_audit_log (admin_user_id, action, record_table)
         values ($1::uuid, 'entry.list', 'giveaway_entries')`,
        [ADMIN_ID],
      ),
    ),
  /permission denied/i,
)
await expectError(
  "anon cannot call submit_tst_entry",
  () =>
    asRole("anon", () =>
      db.query(`select public.submit_tst_entry($1, 'fixture', null)`, [ADMIN_WALLET]),
    ),
  /permission denied/i,
)

const overloads = await db.query(`
  select p.oid::regprocedure::text as signature
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'apply_tst_admin_entry'
  order by 1
`)
record(
  "only the text,jsonb apply_tst_admin_entry overload exists",
  overloads.rows.length === 1 &&
    overloads.rows[0]?.signature === "apply_tst_admin_entry(text,jsonb)",
  overloads.rows.map((row) => row.signature).join(","),
)
await expectError(
  "the old uuid admin RPC signature cannot be invoked",
  () =>
    db.query(
      `select public.apply_tst_admin_entry($1::uuid, 'list', '{}'::jsonb)`,
      [ADMIN_ID],
    ),
  /does not exist|function public\.apply_tst_admin_entry\(uuid/i,
)

const adminWriters = await db.query(`
  select p.proname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and has_function_privilege('authenticated', p.oid, 'execute')
    and p.proname not in (
      'apply_tst_admin_entry',
      'is_tst_admin',
      'get_tst_public_entries',
      'get_tst_public_winners'
    )
  order by 1
`)
record(
  "no other security definer function grants authenticated admin writes",
  adminWriters.rows.length === 0,
  adminWriters.rows.map((row) => row.proname).join(",") || "none",
)

const privileges = await db.query(`
  select
    has_function_privilege('anon', 'public.apply_tst_admin_entry(text,jsonb)', 'execute') as anon_apply,
    has_function_privilege('authenticated', 'public.apply_tst_admin_entry(text,jsonb)', 'execute') as auth_apply,
    has_function_privilege('service_role', 'public.apply_tst_admin_entry(text,jsonb)', 'execute') as service_apply,
    has_function_privilege('anon', 'public.get_tst_public_entries()', 'execute') as anon_public,
    has_table_privilege('anon', 'public.giveaway_entries', 'select') as anon_select,
    has_table_privilege('authenticated', 'public.giveaway_entries', 'select') as auth_select,
    has_table_privilege('service_role', 'public.giveaway_entries', 'select') as service_select,
    has_table_privilege('service_role', 'public.giveaway_entries', 'insert') as service_insert,
    has_table_privilege('service_role', 'public.giveaway_entries', 'update') as service_update,
    has_table_privilege('service_role', 'public.giveaway_entries', 'delete') as service_delete,
    has_table_privilege('service_role', 'public.giveaway_winners', 'insert') as service_winner_insert,
    has_table_privilege('service_role', 'public.giveaway_claims', 'insert') as service_claim_insert,
    has_table_privilege('service_role', 'public.tst_admins', 'select') as service_admin_select,
    has_table_privilege('service_role', 'public.tst_admins', 'insert') as service_admin_insert,
    has_function_privilege('service_role', 'public.submit_tst_entry(text,text,text)', 'execute') as service_submit,
    has_function_privilege('service_role', 'public.check_founders50_rate_limit(text)', 'execute') as service_rate,
    has_table_privilege('anon', 'public.admin_audit_log', 'select') as anon_audit,
    has_table_privilege('authenticated', 'public.admin_audit_log', 'select') as auth_audit,
    has_table_privilege('service_role', 'public.admin_audit_log', 'insert') as service_audit_insert,
    has_function_privilege('anon', 'public.submit_tst_entry(text,text,text)', 'execute') as anon_submit,
    has_function_privilege('authenticated', 'public.submit_tst_entry(text,text,text)', 'execute') as auth_submit,
    has_function_privilege('anon', 'public.check_founders50_rate_limit(text)', 'execute') as anon_rate,
    has_function_privilege('authenticated', 'public.check_founders50_rate_limit(text)', 'execute') as auth_rate
`)
const privilege = privileges.rows[0]
record(
  "apply_tst_admin_entry is executable by authenticated only",
  privilege.anon_apply === false &&
    privilege.auth_apply === true &&
    privilege.service_apply === false,
)
record(
  "public tracker execute stays available to anon",
  privilege.anon_public === true &&
    privilege.anon_select === false &&
    privilege.auth_select === false &&
    privilege.service_select === false,
)
record(
  "service_role cannot mutate giveaway tables directly and cannot write the audit log",
  privilege.service_insert === false &&
    privilege.service_update === false &&
    privilege.service_delete === false &&
    privilege.service_winner_insert === false &&
    privilege.service_claim_insert === false &&
    privilege.service_admin_select === true &&
    privilege.service_admin_insert === false &&
    privilege.service_submit === true &&
    privilege.service_rate === true &&
    privilege.service_audit_insert === false &&
    privilege.anon_audit === false &&
    privilege.auth_audit === false,
)
record(
  "anon and authenticated cannot call the privileged registration functions",
  privilege.anon_submit === false &&
    privilege.auth_submit === false &&
    privilege.anon_rate === false &&
    privilege.auth_rate === false,
)

const denied = await adminCall(OTHER_ID, "create", {
  walletAddress: ADMIN_WALLET,
  socialHandle: "notadmin",
})
record(
  "authenticated caller without tst_admins membership is forbidden",
  denied?.ok === false && denied?.code === "forbidden",
  denied?.code ?? "no result",
)

const missingAal = await adminCall(
  ADMIN_ID,
  "create",
  {
    walletAddress: ADMIN_WALLET,
    socialHandle: "noaal",
  },
  "",
)
record(
  "administrator with no assurance claim cannot perform an admin action",
  missingAal?.ok === false && missingAal?.code === "mfa",
  missingAal?.code ?? "no result",
)

const created = await adminCall(ADMIN_ID, "create", {
  walletAddress: ADMIN_WALLET,
  socialHandle: "fixture_admin",
  submissionUrl: "https://x.com/TST_COINS/status/1",
  notes: "secret-note",
})
record("administrator create succeeds", created?.ok === true && typeof created?.entryId === "string")

const duplicate = await adminCall(ADMIN_ID, "create", {
  walletAddress: ADMIN_WALLET.toLowerCase(),
  socialHandle: "other_name",
})
record(
  "admin create rejects a case-variant duplicate",
  duplicate?.code === "duplicate",
  duplicate?.code ?? "no result",
)

const notEligible = await adminCall(ADMIN_ID, "update", {
  entryId: created.entryId,
  status: "eligible",
})
record(
  "eligible without the four checks is refused",
  notEligible?.code === "not_eligible",
  notEligible?.code ?? "no result",
)

const updated = await adminCall(ADMIN_ID, "update", {
  entryId: created.entryId,
  status: "eligible",
  x_liked_status: "verified",
  x_reposted_status: "verified",
  x_wallet_commented_status: "verified",
  discord_joined_status: "verified",
})
record("eligible ethereum registration succeeds", updated?.ok === true)

const deleteId = (
  await db.query(`select id from public.giveaway_entries where wallet_address = $1`, [
    DELETE_WALLET,
  ])
).rows[0]?.id
const deleted = await adminCall(ADMIN_ID, "delete", { entryId: deleteId })
const deletedGone = await db.query(
  `select id from public.giveaway_entries where id = $1`,
  [deleteId],
)
record(
  "ethereum registration can be deleted after no correction is required",
  deleted?.ok === true && deletedGone.rows.length === 0,
)

const correctedStillThere = await db.query(
  `select status from public.giveaway_entries where id = $1`,
  [legacyId],
)
record(
  "corrected registration is still present and pending",
  correctedStillThere.rows[0]?.status === "pending",
)

const audit = await db.query(
  `select action, before_state::text as before_state, after_state::text as after_state
   from public.admin_audit_log
   order by created_at asc, action asc`,
)
const byAction = {}
for (const row of audit.rows) {
  byAction[row.action] = (byAction[row.action] ?? 0) + 1
}
record(
  "each successful admin mutation wrote its audit action",
  byAction["entry.list"] === 2 &&
    byAction["entry.create"] === 2 &&
    byAction["entry.update"] === 4 &&
    byAction["entry.correct_wallet"] === 1 &&
    byAction["entry.delete"] === 1,
  JSON.stringify(byAction),
)
const correctionAudit = audit.rows.find((row) => row.action === "entry.correct_wallet")
const correctionAfter = correctionAudit?.after_state ?? ""
const correctionBefore = correctionAudit?.before_state ?? ""
record(
  "wallet correction audit stores a shortened address and unchanged pending status",
  correctionAfter.includes(shorten(CORRECTED)) &&
    (correctionAfter.includes('"status": "pending"') ||
      correctionAfter.includes('"status":"pending"')) &&
    !correctionAfter.includes(CORRECTED) &&
    !correctionBefore.includes(LEGACY) &&
    correctionBefore.includes(shorten(LEGACY)),
)
const auditText = JSON.stringify(audit.rows)
record(
  "audit rows omit notes, handles, and full addresses",
  !auditText.includes("secret-note") &&
    !auditText.includes("reviewed fixture note") &&
    !auditText.includes(LEGACY_NOTE) &&
    !auditText.includes(LEGACY_HANDLE) &&
    !auditText.includes(ADMIN_WALLET) &&
    !auditText.includes(CORRECTED) &&
    !auditText.includes(DELETE_WALLET) &&
    !auditText.includes(LEGACY),
)

const flags = await db.query(`
  select c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('giveaway_entries', 'giveaway_winners', 'giveaway_claims', 'tst_admins', 'admin_audit_log')
`)
record(
  "row level security is enabled and forced",
  flags.rows.length === 5 &&
    flags.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity),
)

await expectError(
  "service_role cannot insert giveaway_entries directly",
  () =>
    asRole("service_role", () =>
      db.query(
        `insert into public.giveaway_entries (wallet_address, status)
         values ($1, 'pending')`,
        ["0x4444444444444444444444444444444444444444"],
      ),
    ),
  /permission denied/i,
)
await expectError(
  "service_role cannot update giveaway_entries directly",
  () =>
    asRole("service_role", () =>
      db.query(`update public.giveaway_entries set notes = 'bypass'`),
    ),
  /permission denied/i,
)
await expectError(
  "service_role cannot delete giveaway_entries directly",
  () =>
    asRole("service_role", () => db.query(`delete from public.giveaway_entries`)),
  /permission denied/i,
)

const adminSelect = await asRole("service_role", () =>
  db.query(`select user_id from public.tst_admins where user_id = $1::uuid`, [ADMIN_ID]),
)
record(
  "service_role can read tst_admins for the membership check",
  adminSelect.rows.length === 1,
)

const beforeRollback = await db.query(
  `select count(*)::int as entries from public.giveaway_entries`,
)
const auditsBeforeRollback = await db.query(
  `select count(*)::int as n from public.admin_audit_log`,
)
const notesBeforeRollback = await db.query(
  `select notes, status from public.giveaway_entries where id = $1`,
  [created.entryId],
)

await db.exec(`
  create or replace function public.fail_audit_insert()
  returns trigger
  language plpgsql
  as $$
  begin
    raise exception 'forced audit failure';
  end;
  $$;
  create trigger fail_audit_insert
    before insert on public.admin_audit_log
    for each row
    execute function public.fail_audit_insert();
`)

await expectError(
  "audit insert failure aborts the admin mutation",
  () =>
    adminCall(ADMIN_ID, "update", {
      entryId: created.entryId,
      notes: "must-roll-back",
    }),
  /forced audit failure/,
)

await db.exec(`
  drop trigger fail_audit_insert on public.admin_audit_log;
  drop function public.fail_audit_insert();
`)

const afterRollback = await db.query(
  `select count(*)::int as entries from public.giveaway_entries`,
)
const auditsAfterRollback = await db.query(
  `select count(*)::int as n from public.admin_audit_log`,
)
const notesAfterRollback = await db.query(
  `select notes, status from public.giveaway_entries where id = $1`,
  [created.entryId],
)
record(
  "failed audit insert rolls back the admin mutation",
  afterRollback.rows[0].entries === beforeRollback.rows[0].entries &&
    auditsAfterRollback.rows[0].n === auditsBeforeRollback.rows[0].n &&
    notesAfterRollback.rows[0].notes === notesBeforeRollback.rows[0].notes &&
    notesAfterRollback.rows[0].status === notesBeforeRollback.rows[0].status &&
    notesAfterRollback.rows[0].notes !== "must-roll-back",
)

const failed = results.filter((item) => !item.ok).length
console.log(`RESULT ${results.length - failed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
