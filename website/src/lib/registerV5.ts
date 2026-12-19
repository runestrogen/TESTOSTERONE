// Production register v5 accepts a Solana-shaped wallet and these four fields.
// The live form trims input and lets the function reject an invalid address.

export const REGISTER_V5_WALLET = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export type RegisterV5Payload = {
  walletAddress: string
  socialHandle: string
  submissionUrl: string
  turnstileToken: string
}

export function registerV5Payload(fields: RegisterV5Payload): RegisterV5Payload {
  return {
    walletAddress: fields.walletAddress,
    socialHandle: fields.socialHandle,
    submissionUrl: fields.submissionUrl,
    turnstileToken: fields.turnstileToken,
  }
}

export function isRegisterV5Wallet(value: string) {
  return REGISTER_V5_WALLET.test(value)
}
