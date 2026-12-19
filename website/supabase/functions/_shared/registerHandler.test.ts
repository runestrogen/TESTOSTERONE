import assert from "node:assert/strict"
import test from "node:test"
import { handleFoundersRegistration, type RegisterDeps } from "./registerHandler.ts"

const VALID_WALLET = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"
const SITE = "https://testosteronecoin.shop"

type CallLog = {
  turnstile: number
  rateLimit: number
  submit: number
  submitted: unknown
  hashedIp: string | null
}

function deps(overrides: Partial<RegisterDeps> = {}, log: CallLog = {
  turnstile: 0,
  rateLimit: 0,
  submit: 0,
  submitted: null,
  hashedIp: null,
}): { deps: RegisterDeps; log: CallLog } {
  const base: RegisterDeps = {
    turnstileSecret: "fixture-turnstile-secret",
    rateLimitSecret: "fixture-rate-secret",
    verifyTurnstile: async () => {
      log.turnstile += 1
      return { success: true, hostname: "testosteronecoin.shop" }
    },
    hashIp: async (ip) => {
      log.hashedIp = ip
      return "a".repeat(64)
    },
    checkRateLimit: async () => {
      log.rateLimit += 1
      return { data: true, error: null }
    },
    submitEntry: async (fields) => {
      log.submit += 1
      log.submitted = fields
      return { data: "11111111-1111-4111-8111-111111111111", error: null }
    },
  }

  return { deps: { ...base, ...overrides }, log }
}

function registrationRequest(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return new Request("https://example.test/register", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: SITE,
      "cf-connecting-ip": "203.0.113.10",
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

const validBody = {
  walletAddress: VALID_WALLET.toLowerCase(),
  socialHandle: "@TST_User",
  submissionUrl: "https://x.com/TST_COINS/status/1",
  turnstileToken: "turnstile-token",
}

test("a valid fixture registration calls the RPC and returns a generic success", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  const body = await response.json()

  assert.equal(response.status, 201)
  assert.equal(response.headers.get("access-control-allow-origin"), SITE)
  assert.deepEqual(body, {
    success: true,
    message: "Your registration has been received.",
  })
  assert.equal(JSON.stringify(body).includes(VALID_WALLET), false)
  assert.equal(log.submit, 1)
  assert.deepEqual(log.submitted, {
    walletAddress: VALID_WALLET,
    socialHandle: "TST_User",
    submissionUrl: "https://x.com/TST_COINS/status/1",
  })
  assert.equal(log.hashedIp, "203.0.113.10")
})

test("an optional submission URL may be omitted", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(
    registrationRequest({ ...validBody, submissionUrl: "" }),
    mock,
  )
  assert.equal(response.status, 201)
  assert.equal((log.submitted as { submissionUrl: string | null }).submissionUrl, null)
})

test("an invalid Ethereum address is rejected before Turnstile and the RPC", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(
    registrationRequest({
      ...validBody,
      walletAddress: "11111111111111111111111111111111",
    }),
    mock,
  )
  const body = await response.json()
  assert.equal(response.status, 400)
  assert.equal(body.error, "Enter a valid Ethereum address. Solana addresses are not accepted.")
  assert.equal(log.turnstile, 0)
  assert.equal(log.submit, 0)
})

test("an invalid X handle is rejected before the RPC", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(
    registrationRequest({ ...validBody, socialHandle: "bad-handle" }),
    mock,
  )
  assert.equal(response.status, 400)
  assert.equal(log.submit, 0)
})

test("an invalid submission URL is rejected before the RPC", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(
    registrationRequest({ ...validBody, submissionUrl: "https://example.com/post" }),
    mock,
  )
  assert.equal(response.status, 400)
  assert.equal(log.submit, 0)
})

test("a failed Turnstile check does not call the rate limiter or the RPC", async () => {
  const { deps: mock, log } = deps({
    verifyTurnstile: async () => ({ success: false, hostname: "testosteronecoin.shop" }),
  })
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  const body = await response.json()
  assert.equal(response.status, 403)
  assert.equal(body.error, "Security verification failed. Please try again.")
  assert.equal(log.rateLimit, 0)
  assert.equal(log.submit, 0)
})

test("a Turnstile hostname outside the allow-list is rejected", async () => {
  const { deps: mock, log } = deps({
    verifyTurnstile: async () => ({ success: true, hostname: "evil.example" }),
  })
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  assert.equal(response.status, 403)
  assert.equal(log.submit, 0)
})

test("rate-limit rejection returns 429 and does not register", async () => {
  const { deps: mock, log } = deps({
    checkRateLimit: async () => ({ data: false, error: null }),
  })
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  const body = await response.json()
  assert.equal(response.status, 429)
  assert.equal(body.error, "Too many registration attempts. Please try again later.")
  assert.equal(log.submit, 0)
})

test("a spoofed x-forwarded-for value is ignored when cf-connecting-ip is absent", async () => {
  const { deps: mock, log } = deps()
  const request = registrationRequest(validBody)
  request.headers.delete("cf-connecting-ip")
  request.headers.set("x-forwarded-for", "198.51.100.20")
  const response = await handleFoundersRegistration(request, mock)
  assert.equal(response.status, 503)
  assert.equal(log.submit, 0)
  assert.equal(log.hashedIp, null)
})

test("a duplicate registration returns a generic conflict", async () => {
  const { deps: mock } = deps({
    submitEntry: async () => ({ data: null, error: { code: "23505" } }),
  })
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  const body = await response.json()
  assert.equal(response.status, 409)
  assert.equal(body.error, "This wallet address has already registered.")
})

test("a database failure returns a generic error without internal details", async () => {
  const { deps: mock } = deps({
    submitEntry: async () => ({
      data: null,
      error: { code: "XX000" },
    }),
  })
  const response = await handleFoundersRegistration(registrationRequest(validBody), mock)
  const text = await response.text()
  assert.equal(response.status, 500)
  assert.equal(text.includes("XX000"), false)
  assert.equal(text.includes("postgres"), false)
  assert.match(text, /could not complete your registration/)
})

test("an oversized body is rejected before Turnstile", async () => {
  const { deps: mock, log } = deps()
  const request = new Request("https://example.test/register", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: SITE,
      "cf-connecting-ip": "203.0.113.10",
    },
    body: "x".repeat(8193),
  })
  const response = await handleFoundersRegistration(request, mock)
  assert.equal(response.status, 413)
  assert.equal(log.turnstile, 0)
})

test("a disallowed origin is rejected and receives no CORS allow header", async () => {
  const { deps: mock, log } = deps()
  const response = await handleFoundersRegistration(
    registrationRequest(validBody, { origin: "https://evil.example" }),
    mock,
  )
  assert.equal(response.status, 403)
  assert.equal(response.headers.get("access-control-allow-origin"), null)
  assert.equal(log.submit, 0)
})

test("an allowed preflight receives the site CORS header", async () => {
  const { deps: mock } = deps()
  const response = await handleFoundersRegistration(
    new Request("https://example.test/register", {
      method: "OPTIONS",
      headers: { origin: SITE },
    }),
    mock,
  )
  assert.equal(response.status, 204)
  assert.equal(response.headers.get("access-control-allow-origin"), SITE)
})
