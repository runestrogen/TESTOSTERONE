// Ethereum address checks for Founders 50.
// A valid entry is 0x plus 40 hex characters.
// All-lowercase and all-uppercase forms are accepted.
// Mixed case must match EIP-55. Solana addresses are rejected.

const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an,
  0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an,
  0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
] as const

const ROTATION = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18,
  39, 61, 20, 44,
] as const

const PI_LANE = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14,
  22, 9, 6, 1,
] as const

const MASK_64 = (1n << 64n) - 1n

function rotateLeft(value: bigint, bits: number): bigint {
  return ((value << BigInt(bits)) | (value >> BigInt(64 - bits))) & MASK_64
}

function keccakF(state: bigint[]): void {
  const bc = new Array<bigint>(5)

  for (let round = 0; round < 24; round += 1) {
    for (let i = 0; i < 5; i += 1) {
      bc[i] = state[i] ^ state[i + 5] ^ state[i + 10] ^ state[i + 15] ^ state[i + 20]
    }

    for (let i = 0; i < 5; i += 1) {
      const t = bc[(i + 4) % 5] ^ rotateLeft(bc[(i + 1) % 5], 1)
      for (let j = 0; j < 25; j += 5) state[j + i] ^= t
    }

    let t = state[1]
    for (let i = 0; i < 24; i += 1) {
      const j = PI_LANE[i]
      const shifted = rotateLeft(t, ROTATION[i])
      t = state[j]
      state[j] = shifted
    }

    for (let j = 0; j < 25; j += 5) {
      const lane = state.slice(j, j + 5)
      for (let i = 0; i < 5; i += 1) {
        state[j + i] = lane[i] ^ ((~lane[(i + 1) % 5]) & lane[(i + 2) % 5])
        state[j + i] &= MASK_64
      }
    }

    state[0] ^= ROUND_CONSTANTS[round]
  }
}

export function keccak256(input: Uint8Array): Uint8Array {
  const rate = 136
  const state = Array<bigint>(25).fill(0n)
  const padded = new Uint8Array(Math.ceil((input.length + 1) / rate) * rate)
  padded.set(input)
  padded[input.length] = 0x01
  padded[padded.length - 1] |= 0x80

  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let i = 0; i < rate; i += 8) {
      let lane = 0n
      for (let byte = 0; byte < 8; byte += 1) {
        lane |= BigInt(padded[offset + i + byte]) << BigInt(8 * byte)
      }
      state[i / 8] ^= lane
    }
    keccakF(state)
  }

  const output = new Uint8Array(32)
  for (let i = 0; i < 4; i += 1) {
    let lane = state[i]
    for (let byte = 0; byte < 8; byte += 1) {
      output[i * 8 + byte] = Number(lane & 0xffn)
      lane >>= 8n
    }
  }
  return output
}

const HEX_ADDRESS = /^0x[0-9a-fA-F]{40}$/

function checksumBody(lowerHex: string): string {
  const hash = keccak256(new TextEncoder().encode(lowerHex))
  let body = ""

  for (let index = 0; index < lowerHex.length; index += 1) {
    const nibble = (hash[index >> 1] >> (index % 2 === 0 ? 4 : 0)) & 0x0f
    body += nibble >= 8 ? lowerHex[index].toUpperCase() : lowerHex[index]
  }

  return body
}

export function toChecksumAddress(value: string): string | null {
  const trimmed = value.trim().replace(/^0X/, "0x")
  if (!HEX_ADDRESS.test(trimmed)) return null

  const body = trimmed.slice(2)
  const lower = body.toLowerCase()
  const checksummed = checksumBody(lower)

  if (body !== lower && body !== body.toUpperCase() && body !== checksummed) {
    return null
  }

  return `0x${checksummed}`
}

export function ethereumAddressProblem(value: string): boolean {
  return toChecksumAddress(value) === null
}
