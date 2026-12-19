import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const app = readFileSync(new URL("../../../src/App.tsx", import.meta.url), "utf8")
const adminFn = readFileSync(
  new URL("../founders-50-admin/index.ts", import.meta.url),
  "utf8",
)
const adminHandler = readFileSync(
  new URL("./adminHandler.ts", import.meta.url),
  "utf8",
)
const config = readFileSync(new URL("../../config.jsonc", import.meta.url), "utf8")

test("GitHub OAuth returns to the admin route on the current origin", () => {
  assert.match(app, /provider:\s*'github'/)
  assert.match(app, /redirectTo:\s*`\$\{window\.location\.origin\}\/admin`/)
})

test("TOTP enrollment and challenge stay on the admin screen", () => {
  assert.match(app, /supabase\.auth\.mfa\.enroll\(/)
  assert.match(app, /factorType:\s*'totp'/)
  assert.match(app, /supabase\.auth\.mfa\.challenge\(/)
  assert.match(app, /supabase\.auth\.mfa\.verify\(/)
  assert.match(app, /getAuthenticatorAssuranceLevel\(/)
})

test("the dashboard renders only after admin membership and AAL2", () => {
  assert.match(app, /supabase\.rpc\('is_tst_admin'\)/)
  assert.match(
    app,
    /authorized === true && mfa\.phase === 'ready'/,
  )
  assert.match(app, /currentLevel === 'aal2'/)
})

test("a session change clears admin authorization and entries", () => {
  assert.match(app, /onAuthStateChange/)
  assert.match(app, /setAuthorized\(null\)/)
  assert.match(app, /setMfa\(\{ phase: 'checking' \}\)/)
  assert.match(app, /setEntries\(\[\]\)/)
})

test("logout signs out and clears local admin state", () => {
  assert.match(app, /supabase\.auth\.signOut\(\)/)
  assert.match(app, /setUser\(null\)/)
})

test("the website does not write giveaway tables directly", () => {
  assert.equal(app.includes(".from('giveaway_"), false)
  assert.equal(app.includes('.from("giveaway_'), false)
})

test("the admin function requires a verified user JWT and AAL2 before the RPC", () => {
  assert.match(config, /"founders-50-admin"[\s\S]*"verify_jwt": true/)
  assert.match(adminFn, /auth:\s*"user"/)
  assert.match(adminFn, /Deno\.env\.get\("SUPABASE_URL"\)/)
  assert.equal(adminFn.includes("ykjbcprljdtbqzqlxppc"), false)
  const aalAt = adminHandler.indexOf('deps.jwtClaims?.aal !== "aal2"')
  const rpcAt = adminHandler.indexOf("deps.applyAdmin")
  const bodyAal = adminHandler.includes("body.aal") || adminHandler.includes("payload.aal")
  assert.equal(aalAt >= 0, true)
  assert.equal(rpcAt > aalAt, true)
  assert.equal(bodyAal, false)
  assert.match(adminFn, /ctx\.supabase\.rpc\(\s*"apply_tst_admin_entry"/)
  assert.equal(adminFn.includes("p_admin_user_id"), false)
  assert.equal(adminFn.includes("ctx.supabaseAdmin.rpc"), false)
})

test("the website still calls the admin edge function and does not call the admin RPC", () => {
  assert.match(app, /functions\.invoke\(\s*'founders-50-admin'/)
  assert.equal(app.includes("apply_tst_admin_entry"), false)
})

test("an unauthenticated admin call is rejected by JWT verification settings", () => {
  assert.match(config, /"founders-50-admin"[\s\S]*"verify_jwt": true/)
  assert.match(adminHandler, /deps\.userClaims\?\.id \?\? deps\.userClaims\?\.sub/)
})
