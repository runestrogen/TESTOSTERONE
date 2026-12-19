import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { adminAuthorizationGate } from "./adminGate.ts"

test("an authenticated non-admin is forbidden even at aal2", () => {
  assert.deepEqual(
    adminAuthorizationGate({ isAdmin: false, aal: "aal2" }),
    { ok: false, code: "forbidden" },
  )
})

test("an authenticated non-admin at aal1 is forbidden", () => {
  assert.deepEqual(
    adminAuthorizationGate({ isAdmin: false, aal: "aal1" }),
    { ok: false, code: "forbidden" },
  )
})

test("an aal1 administrator cannot pass the admin gate", () => {
  assert.deepEqual(
    adminAuthorizationGate({ isAdmin: true, aal: "aal1" }),
    { ok: false, code: "mfa" },
  )
})

test("an administrator with no assurance level cannot pass the admin gate", () => {
  assert.deepEqual(
    adminAuthorizationGate({ isAdmin: true, aal: undefined }),
    { ok: false, code: "mfa" },
  )
})

test("an aal2 administrator passes the admin gate", () => {
  assert.deepEqual(
    adminAuthorizationGate({ isAdmin: true, aal: "aal2" }),
    { ok: true },
  )
})

test("the admin function applies the gate before the user-scoped rpc", () => {
  const source = readFileSync(
    new URL("../founders-50-admin/index.ts", import.meta.url),
    "utf8",
  )
  const handler = readFileSync(new URL("./adminHandler.ts", import.meta.url), "utf8")
  const identityAt = handler.indexOf("deps.userClaims?.id ?? deps.userClaims?.sub")
  const aalAt = handler.indexOf('deps.jwtClaims?.aal !== "aal2"')
  const adminLookupAt = handler.indexOf("deps.lookupAdmin")
  const gateAt = handler.indexOf("adminAuthorizationGate(")
  const rpcAt = handler.indexOf("deps.applyAdmin")

  assert.equal(identityAt >= 0, true)
  assert.equal(aalAt > identityAt, true)
  assert.equal(adminLookupAt > aalAt, true)
  assert.equal(gateAt > adminLookupAt, true)
  assert.equal(rpcAt > gateAt, true)
  assert.match(source, /lookupAdmin:[\s\S]*ctx\.supabaseAdmin/)
  assert.match(source, /applyAdmin:[\s\S]*ctx\.supabase\.rpc/)
  assert.equal(source.includes("ctx.supabaseAdmin.rpc"), false)
  assert.equal(source.includes("p_admin_user_id"), false)
  assert.equal(handler.includes("p_aal"), false)
})
