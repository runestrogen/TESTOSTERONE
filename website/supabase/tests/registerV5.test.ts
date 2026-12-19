import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isRegisterV5Wallet,
  registerV5Payload,
} from '../../src/lib/registerV5.ts'

const SOLANA = '7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDpvcMwJeK'
const ETHEREUM = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'

test('register v5 accepts a Solana-shaped wallet and rejects an Ethereum address', () => {
  assert.equal(isRegisterV5Wallet(SOLANA), true)
  assert.equal(isRegisterV5Wallet(ETHEREUM), false)
  assert.equal(isRegisterV5Wallet('0x' + 'a'.repeat(40)), false)
})

test('the intermediate registration payload matches the live register v5 fields', () => {
  assert.deepEqual(
    registerV5Payload({
      walletAddress: SOLANA,
      socialHandle: 'fixture_user',
      submissionUrl: 'https://x.com/TST_COINS/status/1',
      turnstileToken: 'fixture-token',
    }),
    {
      walletAddress: SOLANA,
      socialHandle: 'fixture_user',
      submissionUrl: 'https://x.com/TST_COINS/status/1',
      turnstileToken: 'fixture-token',
    },
  )
})
