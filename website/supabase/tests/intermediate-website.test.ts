import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const app = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8")
const main = readFileSync(new URL("../../src/main.tsx", import.meta.url), "utf8")
const intermediateMain = readFileSync(
  new URL("../../src/main.intermediate.tsx", import.meta.url),
  "utf8",
)
const registerV5 = readFileSync(
  new URL("../../src/lib/registerV5.ts", import.meta.url),
  "utf8",
)
const publishApp = readFileSync(
  "/home/rinnie/Projects/TESTOSTERONE $TST/TESTOSTERONE-publish/website/src/App.tsx",
  "utf8",
)
const liveRegister = readFileSync(
  "/home/rinnie/Projects/TESTOSTERONE $TST/TESTOSTERONE-publish/website/supabase/functions/founders-50-register/index.ts",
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
const wrangler = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8")

test("the default security build still requires an Ethereum registration address", () => {
  assert.match(main, /<App \/>/)
  assert.equal(main.includes('registrationMode="solana"'), false)
  assert.match(app, /registrationMode = 'ethereum'/)
  assert.match(app, /toChecksumAddress\(walletAddress\)/)
  assert.match(app, /Solana addresses are not accepted/)
})

test("the intermediate entry renders the Solana registration mode", () => {
  assert.match(intermediateMain, /<App registrationMode="solana" \/>/)
  assert.match(app, /SOLANA WALLET ADDRESS/)
  assert.match(app, /Your public Solana wallet address/)
  assert.match(app, /maxLength=\{solanaRegistration \? 44 : 42\}/)
  assert.match(app, /registerV5Payload\(/)
})

test("the intermediate registration payload stays compatible with live register v5", () => {
  assert.match(publishApp, /walletAddress,/)
  assert.match(publishApp, /socialHandle,/)
  assert.match(publishApp, /submissionUrl,/)
  assert.match(publishApp, /turnstileToken,/)
  assert.match(registerV5, /walletAddress: fields\.walletAddress/)
  assert.match(registerV5, /socialHandle: fields\.socialHandle/)
  assert.match(registerV5, /submissionUrl: fields\.submissionUrl/)
  assert.match(registerV5, /turnstileToken: fields\.turnstileToken/)
  assert.match(liveRegister, /WALLET_PATTERN = \/\^\[1-9A-HJ-NP-Za-km-z\]\{32,44\}\$\//)
  assert.match(liveRegister, /\.from\("giveaway_entries"\)/)
  assert.equal(app.includes("toChecksumAddress(walletAddress)") && app.includes("solanaRegistration"), true)
})

test("the intermediate public tracker keeps the live Follow column and hides private fields", () => {
  assert.match(publishApp, /x_followed_status', label: 'Followed account'/)
  assert.match(app, /liveTrackerRequirements/)
  assert.match(app, /x_followed_status', label: 'Followed account'/)
  assert.match(app, /registrationMode === 'solana' \? liveTrackerRequirements : trackerRequirements/)
  assert.match(app, /rpc\(\s*'get_tst_public_entries'/)
  assert.match(app, /entry\.wallet_display/)
  const trackerStart = app.indexOf("function PublicTracker")
  const trackerEnd = app.indexOf("function Founders50")
  const trackerSource = app.slice(trackerStart, trackerEnd)
  assert.equal(trackerSource.includes("entry.notes"), false)
  assert.equal(trackerSource.includes("social_handle"), false)
  assert.equal(trackerSource.includes("wallet_address"), false)
  assert.match(app, /Notes, X handles, and emails stay off this page/)
})

test("the intermediate admin path calls founders-50-admin and does not write giveaway tables", () => {
  assert.match(app, /functions\.invoke\(\s*'founders-50-admin'/)
  assert.match(app, /action: 'list'/)
  assert.match(app, /action: 'create'/)
  assert.match(app, /action: 'update'/)
  assert.match(app, /action: 'delete'/)
  assert.match(app, /action: 'correct_wallet'/)
  assert.equal(app.includes(".from('giveaway_"), false)
  assert.equal(app.includes('.from("giveaway_'), false)
  assert.equal(app.includes("apply_tst_admin_entry"), false)
  assert.equal(app.includes("service_role"), false)
})

test("phase 1 and lockdown still allow the live register insert used by the intermediate form", () => {
  assert.equal(adminSql.includes("revoke all on table public.giveaway_entries"), false)
  assert.match(lockdownSql, /grant select, insert on table public\.giveaway_entries to service_role/)
  assert.match(adminSql, /create function public\.apply_tst_admin_entry/)
})

test("the intermediate build does not change the production Worker config", () => {
  assert.match(wrangler, /"name": "testosteronecoin"/)
  assert.match(wrangler, /"directory": "\.\/dist"/)
  assert.equal(wrangler.includes("dist-intermediate"), false)
})
