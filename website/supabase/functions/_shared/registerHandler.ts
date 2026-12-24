// Locally testable Founders 50 registration handler.
// Turnstile, rate limiting, and the database RPC are injected so tests
// can use fixtures and mocks. The deployed function supplies the real
// secrets and service-role calls.

import {
  REGISTER_ALLOWED_ORIGINS,
  clientIpFromHeaders,
  parseRegistrationFields,
  readRegisterJson,
  registrationAllowedByRateLimit,
  registrationOriginAllowed,
} from "./registerRequest.ts"

const ALLOWED_HOSTNAMES = new Set([
  "localhost",
  "testosteronecoin.shop",
])

export type TurnstileResult = {
  success?: boolean
  hostname?: string
} | null

export type RegisterDeps = {
  turnstileSecret: string | undefined
  rateLimitSecret: string | undefined
  verifyTurnstile: (token: string, secret: string) => Promise<TurnstileResult>
  hashIp: (ipAddress: string, secret: string) => Promise<string>
  checkRateLimit: (ipHash: string) => Promise<{
    data: unknown
    error: { code?: string } | null
  }>
  submitEntry: (fields: {
    walletAddress: string
    socialHandle: string
    submissionUrl: string | null
  }) => Promise<{
    data: unknown
    error: { code?: string } | null
  }>
}

function corsHeaders(origin: string | null) {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  })

  if (origin && REGISTER_ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin)
  }

  return headers
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
) {
  return Response.json(body, {
    status,
    headers: corsHeaders(origin),
  })
}

export async function handleFoundersRegistration(
  req: Request,
  deps: RegisterDeps,
): Promise<Response> {
  const origin = req.headers.get("origin")

  if (!registrationOriginAllowed(origin)) {
    return jsonResponse(
      { error: "This website is not permitted to register." },
      403,
      origin,
    )
  }

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin),
    })
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, origin)
  }

  const parsedBody = await readRegisterJson(req)
  if (!parsedBody.ok) {
    return jsonResponse({ error: parsedBody.error }, parsedBody.status, origin)
  }

  const fields = parseRegistrationFields(parsedBody.body)
  if (!fields.ok) {
    return jsonResponse({ error: fields.error }, 400, origin)
  }

  if (!deps.turnstileSecret) {
    return jsonResponse(
      { error: "Registration is temporarily unavailable." },
      500,
      origin,
    )
  }

  let verification: TurnstileResult
  try {
    verification = await deps.verifyTurnstile(
      fields.turnstileToken,
      deps.turnstileSecret,
    )
  } catch {
    return jsonResponse(
      { error: "Security verification is temporarily unavailable." },
      503,
      origin,
    )
  }

  if (
    !verification ||
    verification.success !== true ||
    !verification.hostname ||
    !ALLOWED_HOSTNAMES.has(verification.hostname)
  ) {
    return jsonResponse(
      { error: "Security verification failed. Please try again." },
      403,
      origin,
    )
  }

  const clientIp = clientIpFromHeaders(req.headers)
  if (!deps.rateLimitSecret || !clientIp) {
    return jsonResponse(
      { error: "Registration is temporarily unavailable." },
      503,
      origin,
    )
  }

  let ipHash: string
  try {
    ipHash = await deps.hashIp(clientIp, deps.rateLimitSecret)
  } catch {
    return jsonResponse(
      { error: "Registration is temporarily unavailable." },
      503,
      origin,
    )
  }

  const rateLimit = await deps.checkRateLimit(ipHash)
  if (rateLimit.error) {
    return jsonResponse(
      { error: "Registration is temporarily unavailable." },
      503,
      origin,
    )
  }

  if (!registrationAllowedByRateLimit(rateLimit.data)) {
    return jsonResponse(
      { error: "Too many registration attempts. Please try again later." },
      429,
      origin,
    )
  }

  const submitted = await deps.submitEntry({
    walletAddress: fields.walletAddress,
    socialHandle: fields.socialHandle,
    submissionUrl: fields.submissionUrl,
  })

  if (submitted.error) {
    if (submitted.error.code === "23505") {
      return jsonResponse(
        { error: "This wallet address has already registered." },
        409,
        origin,
      )
    }

    return jsonResponse(
      { error: "We could not complete your registration. Please try again." },
      500,
      origin,
    )
  }

  if (typeof submitted.data !== "string" || submitted.data.length === 0) {
    return jsonResponse(
      { error: "We could not complete your registration. Please try again." },
      500,
      origin,
    )
  }

  return jsonResponse(
    {
      success: true,
      message: "Your registration has been received.",
    },
    201,
    origin,
  )
}
