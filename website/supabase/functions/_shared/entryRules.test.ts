import assert from "node:assert/strict"
import test from "node:test"
import { validateAdminRequest } from "./entryRules.ts"

const ENTRY_ID = "11111111-1111-4111-8111-111111111111"
const ETH_WALLET = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"

test("list accepts an empty payload", () => {
  const result = validateAdminRequest({ action: "list", ignored: true })
  assert.deepEqual(result, { ok: true, action: "list", payload: {} })
})

test("create stores the EIP-55 form of an Ethereum address", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: ` ${ETH_WALLET.toLowerCase()} `,
    socialHandle: "@TST_User",
    submissionUrl: "https://x.com/TST_COINS/status/1",
    notes: " checked the repost ",
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.payload.walletAddress, ETH_WALLET)
  assert.equal(result.payload.socialHandle, "TST_User")
  assert.equal(result.payload.notes, "checked the repost")
})

test("create stores one checksum for lower and upper case", () => {
  const lower = validateAdminRequest({
    action: "create",
    walletAddress: ETH_WALLET.toLowerCase(),
    socialHandle: "TST_User",
  })
  const upper = validateAdminRequest({
    action: "create",
    walletAddress: ETH_WALLET.toUpperCase(),
    socialHandle: "TST_User",
  })

  assert.equal(lower.ok, true)
  assert.equal(upper.ok, true)
  if (!lower.ok || !upper.ok) return
  assert.equal(lower.payload.walletAddress, ETH_WALLET)
  assert.equal(upper.payload.walletAddress, ETH_WALLET)
})

test("create rejects a Solana address", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: "11111111111111111111111111111111",
    socialHandle: "TST_User",
  })

  assert.deepEqual(result, { ok: false, code: "invalid" })
})

test("create rejects a non-X submission link", () => {
  const result = validateAdminRequest({
    action: "create",
    walletAddress: ETH_WALLET,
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
    walletAddress: ETH_WALLET,
  })

  assert.equal(allowed.ok, true)
  assert.deepEqual(walletEdit, { ok: false, code: "invalid" })
})

test("correct_wallet stores the EIP-55 address on the same entry", () => {
  const result = validateAdminRequest({
    action: "correct_wallet",
    entryId: ENTRY_ID.toUpperCase(),
    walletAddress: ETH_WALLET.toLowerCase(),
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.payload.entryId, ENTRY_ID)
  assert.equal(result.payload.walletAddress, ETH_WALLET)
})

test("correct_wallet rejects a Solana address", () => {
  const result = validateAdminRequest({
    action: "correct_wallet",
    entryId: ENTRY_ID,
    walletAddress: "11111111111111111111111111111111",
  })

  assert.deepEqual(result, { ok: false, code: "invalid" })
})

test("delete requires a uuid", () => {
  assert.deepEqual(
    validateAdminRequest({ action: "delete", entryId: "participant-1" }),
    { ok: false, code: "invalid" },
  )
})
