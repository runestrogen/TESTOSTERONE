import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { handleFoundersAdmin, type AdminHandlerDeps } from "./adminHandler.ts"

const ADMIN_ID = "11111111-1111-4111-8111-111111111111"
const OTHER_ID = "22222222-2222-4222-8222-222222222222"
const SITE = "https://testosteronecoin.shop"

type CallLog = {
  lookups: string[]
  rpc: Array<{ action: string; payload: Record<string, string | null> }>
}

function request(body: unknown, origin = SITE) {
  return new Request("https://example.test/founders-50-admin", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      authorization: "Bearer fixture-user-token",
    },
    body: JSON.stringify(body),
  })
}

function deps(
  overrides: Partial<AdminHandlerDeps> = {},
  log: CallLog = { lookups: [], rpc: [] },
): { deps: AdminHandlerDeps; log: CallLog } {
  const base: AdminHandlerDeps = {
    userClaims: { id: ADMIN_ID },
    jwtClaims: { aal: "aal2" },
    lookupAdmin: async (userId) => {
      log.lookups.push(userId)
      return { data: userId === ADMIN_ID ? { user_id: userId } : null, error: null }
    },
    applyAdmin: async (action, payload) => {
      log.rpc.push({ action, payload })
      return { data: { ok: true, entries: [] }, error: null }
    },
  }

  return { deps: { ...base, ...overrides }, log }
}

async function read(response: Response) {
  return {
    status: response.status,
    body: await response.json() as { ok?: boolean; code?: string },
  }
}

test("an aal2 administrator reaches the user-scoped admin RPC", async () => {
  const { deps: handlerDeps, log } = deps()
  const result = await read(await handleFoundersAdmin(request({ action: "list" }), handlerDeps))

  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.deepEqual(log.lookups, [ADMIN_ID])
  assert.deepEqual(log.rpc, [{ action: "list", payload: {} }])
})

test("an aal1 administrator is rejected before membership lookup and the RPC", async () => {
  const { deps: handlerDeps, log } = deps({ jwtClaims: { aal: "aal1" } })
  const result = await read(await handleFoundersAdmin(request({ action: "list" }), handlerDeps))

  assert.equal(result.status, 403)
  assert.equal(result.body.code, "mfa")
  assert.deepEqual(log.lookups, [])
  assert.deepEqual(log.rpc, [])
})

test("a non-admin is rejected and the admin RPC is not called", async () => {
  const { deps: handlerDeps, log } = deps({ userClaims: { id: OTHER_ID } })
  const result = await read(await handleFoundersAdmin(request({ action: "list" }), handlerDeps))

  assert.equal(result.status, 403)
  assert.equal(result.body.code, "forbidden")
  assert.deepEqual(log.lookups, [OTHER_ID])
  assert.deepEqual(log.rpc, [])
})

test("caller-supplied user ids and AAL values are ignored", async () => {
  const { deps: handlerDeps, log } = deps({
    userClaims: { id: OTHER_ID },
    jwtClaims: { aal: "aal1" },
  })
  const result = await read(
    await handleFoundersAdmin(
      request({
        action: "list",
        aal: "aal2",
        adminUserId: ADMIN_ID,
        user_id: ADMIN_ID,
      }),
      handlerDeps,
    ),
  )

  assert.equal(result.status, 403)
  assert.equal(result.body.code, "mfa")
  assert.deepEqual(log.lookups, [])
  assert.deepEqual(log.rpc, [])
})

test("missing verified claims fail closed", async () => {
  const { deps: handlerDeps, log } = deps({ userClaims: null, jwtClaims: null })
  const result = await read(await handleFoundersAdmin(request({ action: "list" }), handlerDeps))

  assert.equal(result.status, 403)
  assert.equal(result.body.code, "forbidden")
  assert.deepEqual(log.lookups, [])
  assert.deepEqual(log.rpc, [])
})

test("an invalid verified user id fails closed", async () => {
  const { deps: handlerDeps, log } = deps({ userClaims: { sub: "not-a-user" } })
  const result = await read(await handleFoundersAdmin(request({ action: "list" }), handlerDeps))

  assert.equal(result.status, 403)
  assert.equal(result.body.code, "forbidden")
  assert.deepEqual(log.rpc, [])
})

test("an RPC failure returns a generic unavailable code", async () => {
  const { deps: handlerDeps } = deps({
    applyAdmin: async () => ({
      data: null,
      error: { code: "42501", message: "permission denied for function apply_tst_admin_entry" },
    }),
  })
  const response = await handleFoundersAdmin(request({ action: "list" }), handlerDeps)
  const text = await response.text()

  assert.equal(response.status, 503)
  assert.equal(text.includes("permission denied"), false)
  assert.equal(text.includes("apply_tst_admin_entry"), false)
  assert.match(text, /"code":"unavailable"/)
})

test("the admin entrypoint verifies the user JWT and wires the user-scoped RPC", () => {
  const source = readFileSync(
    new URL("../founders-50-admin/index.ts", import.meta.url),
    "utf8",
  )
  const config = readFileSync(new URL("../../config.jsonc", import.meta.url), "utf8")

  assert.match(config, /"founders-50-admin"[\s\S]*"verify_jwt": true/)
  assert.match(source, /auth:\s*"user"/)
  assert.match(source, /audience:\s*"authenticated"/)
  assert.match(source, /Deno\.env\.get\("SUPABASE_URL"\)/)
  assert.match(source, /fromSupabaseUrl\(PROJECT_URL\)/)
  assert.equal(source.includes("ykjbcprljdtbqzqlxppc"), false)
  assert.equal(source.includes("nndchqaalsvonrruwwvu"), false)
  assert.match(source, /ctx\.supabaseAdmin[\s\S]*from\("tst_admins"\)/)
  assert.match(source, /ctx\.supabase\.rpc\(\s*"apply_tst_admin_entry"/)
  assert.equal(source.includes("ctx.supabaseAdmin.rpc"), false)
  assert.equal(source.includes("p_admin_user_id"), false)
  assert.equal(source.includes("service_role"), false)
})
