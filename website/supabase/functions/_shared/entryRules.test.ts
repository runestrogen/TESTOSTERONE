import assert from "node:assert/strict"
import test from "node:test"
import { validateAdminRequest } from "./entryRules.ts"

const ENTRY_ID = "11111111-1111-4111-8111-111111111111"
const SOLANA_WALLET = "11111111111111111111111111111111"

test("list accepts an empty payload", () => {
  const result = validateAdminRequest({ action: "list", ignored: true })
  assert.deepEqual(result, { ok: true, action: "list", payload: {} })
})

test("create keeps the Solana entry-identifier pattern", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: ` ${SOLANA_WALLET} `,
    socialHandle: "@TST_User",
    submissionUrl: "https://x.com/TST_COINS/status/1",
    notes: " checked the repost ",
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.payload.walletAddress, SOLANA_WALLET)
  assert.equal(result.payload.socialHandle, "TST_User")
  assert.equal(result.payload.notes, "checked the repost")
})

test("create rejects an Ethereum address", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: "0x1111111111111111111111111111111111111111",
    socialHandle: "TST_User",
  })

  assert.deepEqual(result, { ok: false, code: "invalid" })
})

test("create rejects a non-X submission link", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: SOLANA_WALLET,
    socialHandle: "TST_User",
    submissionUrl: "https://example.com/post",
  })

  assert.deepEqual(result, { ok: false, code: "invalid" })
})

test("update accepts one verification change and rejects a wallet edit", () => {
  const allowed = validateAdminRequest({
    action: "update",
    entryId: ENTRY_ID,
    x_liked_status: "verified",
  })
  const walletEdit = validateAdminRequest({
    action: "update",
    entryId: ENTRY_ID,
    walletAddress: SOLANA_WALLET,
  })

  assert.equal(allowed.ok, true)
  assert.deepEqual(walletEdit, { ok: false, code: "invalid" })
})

test("delete requires a uuid", () => {
  assert.deepEqual(
    validateAdminRequest({ action: "delete", entryId: "participant-1" }),
    { ok: false, code: "invalid" },
  )
})
