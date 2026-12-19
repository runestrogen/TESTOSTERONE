import assert from "node:assert/strict"
import test from "node:test"
import { keccak256, toChecksumAddress } from "./ethereumAddress.ts"

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

test("keccak256 matches the empty-string vector", () => {
  assert.equal(
    hex(keccak256(new Uint8Array())),
    "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
  )
})

test("EIP-55 accepts checksum, lower, and upper forms", () => {
  const checksum = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"
  assert.equal(toChecksumAddress(checksum), checksum)
  assert.equal(toChecksumAddress(checksum.toLowerCase()), checksum)
  assert.equal(toChecksumAddress(checksum.toUpperCase()), checksum)
})

test("EIP-55 rejects a bad checksum and a Solana address", () => {
  assert.equal(
    toChecksumAddress("0x5aaeb6053F3E94C9b9A09f33669435E7Ef1BeAed"),
    null,
  )
  assert.equal(
    toChecksumAddress("11111111111111111111111111111111"),
    null,
  )
})
