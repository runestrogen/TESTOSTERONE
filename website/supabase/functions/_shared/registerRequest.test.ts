import assert from "node:assert/strict"
import test from "node:test"
import {
  REGISTER_BODY_LIMIT,
  clientIpFromHeaders,
  parseRegistrationFields,
  readRegisterJson,
  registrationAllowedByRateLimit,
  registrationOriginAllowed,
} from "./registerRequest.ts"

const VALID_WALLET = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"

function jsonRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("https://example.test/register", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body,
  })
}

function streamRequest(body: string, headers: Record<string, string> = {}) {
  const bytes = new TextEncoder().encode(body)
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })

  return new Request("https://example.test/register", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: stream,
    duplex: "half",
  } as RequestInit)
}

const validBody = {
  walletAddress: VALID_WALLET,
  socialHandle: "@TST_User",
  submissionUrl: "https://x.com/TST_COINS/status/1",
  turnstileToken: "turnstile-token",
}

test("a valid registration body is accepted when Content-Length is missing", async () => {
  const request = streamRequest(JSON.stringify(validBody))
  assert.equal(request.headers.get("content-length"), null)

  const result = await readRegisterJson(request)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(parseRegistrationFields(result.body), {
    ok: true,
    walletAddress: VALID_WALLET,
    socialHandle: "TST_User",
    submissionUrl: "https://x.com/TST_COINS/status/1",
    turnstileToken: "turnstile-token",
  })
})

test("an oversized body is rejected when Content-Length is missing", async () => {
  const request = streamRequest("x".repeat(REGISTER_BODY_LIMIT + 1))
  assert.equal(request.headers.get("content-length"), null)

  const result = await readRegisterJson(request)
  assert.deepEqual(result, {
    ok: false,
    status: 413,
    error: "Request is too large.",
  })
})

test("an oversized Content-Length is rejected before JSON parsing", async () => {
  const request = jsonRequest("{}", {
    "content-length": String(REGISTER_BODY_LIMIT + 1),
  })
  const result = await readRegisterJson(request)
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.status, 413)
})

test("a body larger than its Content-Length is still rejected", async () => {
  const request = streamRequest("x".repeat(REGISTER_BODY_LIMIT + 1), {
    "content-length": "12",
  })
  const result = await readRegisterJson(request)
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.status, 413)
})

test("malformed JSON is rejected", async () => {
  const result = await readRegisterJson(jsonRequest("{"))
  assert.deepEqual(result, {
    ok: false,
    status: 400,
    error: "Invalid request body.",
  })
})

test("a non-object JSON body is rejected", async () => {
  const result = await readRegisterJson(jsonRequest("[1]"))
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.status, 400)
})

test("an invalid content type is rejected", async () => {
  const request = new Request("https://example.test/register", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify(validBody),
  })
  const result = await readRegisterJson(request)
  assert.deepEqual(result, {
    ok: false,
    status: 415,
    error: "Invalid request body.",
  })
})

test("a missing content type is rejected", async () => {
  const request = streamRequest(JSON.stringify(validBody))
  request.headers.delete("content-type")
  const result = await readRegisterJson(request)
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.status, 415)
})

test("an invalid X handle is rejected", () => {
  assert.deepEqual(
    parseRegistrationFields({ ...validBody, socialHandle: "bad-handle" }),
    { ok: false, error: "Please enter a valid X username." },
  )
})

test("an invalid Ethereum address is rejected", () => {
  assert.deepEqual(
    parseRegistrationFields({
      ...validBody,
      walletAddress: "11111111111111111111111111111111",
    }),
    {
      ok: false,
      error: "Enter a valid Ethereum address. Solana addresses are not accepted.",
    },
  )
})

test("an invalid submission URL is rejected", () => {
  assert.deepEqual(
    parseRegistrationFields({
      ...validBody,
      submissionUrl: "https://example.com/post",
    }),
    { ok: false, error: "Please provide a valid X post link." },
  )
})

test("a missing Turnstile token is rejected", () => {
  assert.deepEqual(
    parseRegistrationFields({ ...validBody, turnstileToken: "   " }),
    { ok: false, error: "Please complete the security verification." },
  )
})

test("an oversized Turnstile token is rejected", () => {
  assert.deepEqual(
    parseRegistrationFields({
      ...validBody,
      turnstileToken: "t".repeat(2049),
    }),
    { ok: false, error: "Please complete the security verification." },
  )
})

test("rate-limit rejection accepts only an explicit true result", () => {
  assert.equal(registrationAllowedByRateLimit(true), true)
  assert.equal(registrationAllowedByRateLimit(false), false)
  assert.equal(registrationAllowedByRateLimit(null), false)
})

test("a disallowed origin is rejected and the site origins stay allowed", () => {
  assert.equal(registrationOriginAllowed("https://evil.example"), false)
  assert.equal(registrationOriginAllowed("https://www.testosteronecoin.shop"), false)
  assert.equal(registrationOriginAllowed("https://testosteronecoin.shop"), true)
  assert.equal(registrationOriginAllowed("http://localhost:5173"), true)
})

test("the client IP comes from cf-connecting-ip and ignores x-forwarded-for", () => {
  const headers = new Headers({
    "cf-connecting-ip": "203.0.113.10",
    "x-forwarded-for": "198.51.100.20, 203.0.113.10",
  })
  assert.equal(clientIpFromHeaders(headers), "203.0.113.10")
})

test("a spoofed x-forwarded-for value is not used when cf-connecting-ip is absent", () => {
  const headers = new Headers({
    "x-forwarded-for": "198.51.100.20",
  })
  assert.equal(clientIpFromHeaders(headers), null)
})
