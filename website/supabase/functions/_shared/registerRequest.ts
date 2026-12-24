// Registration request checks for founders-50-register.
// The body limit is enforced on the bytes actually read, so a missing
// Content-Length header cannot skip it. The client IP comes only from
// cf-connecting-ip. x-forwarded-for is ignored because a caller can set it.

import { toChecksumAddress } from "./ethereumAddress.ts"

export const REGISTER_BODY_LIMIT = 8192

export const REGISTER_ALLOWED_ORIGINS = new Set([
  "http://localhost:5173",
  "https://testosteronecoin.shop",
])

const SUBMISSION_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
])

const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/

export type RegisterBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: number; error: string }

export type RegisterFields =
  | {
    ok: true
    walletAddress: string
    socialHandle: string
    submissionUrl: string | null
    turnstileToken: string
  }
  | { ok: false; error: string }

export function registrationOriginAllowed(origin: string | null): boolean {
  return origin === null || REGISTER_ALLOWED_ORIGINS.has(origin)
}

export function registrationContentTypeAllowed(contentType: string | null): boolean {
  if (!contentType) return false
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase()
  return mediaType === "application/json"
}

export async function readRegisterJson(req: Request): Promise<RegisterBodyResult> {
  if (!registrationContentTypeAllowed(req.headers.get("content-type"))) {
    return { ok: false, status: 415, error: "Invalid request body." }
  }

  const declared = req.headers.get("content-length")
  if (declared !== null && declared !== "") {
    if (!/^[0-9]+$/.test(declared) || Number(declared) > REGISTER_BODY_LIMIT) {
      return { ok: false, status: 413, error: "Request is too large." }
    }
  }

  const reader = req.body?.getReader()
  if (!reader) {
    return { ok: false, status: 400, error: "Invalid request body." }
  }

  const chunks: Uint8Array[] = []
  let total = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > REGISTER_BODY_LIMIT) {
      await reader.cancel()
      return { ok: false, status: 413, error: "Request is too large." }
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return { ok: false, status: 400, error: "Invalid request body." }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "Invalid request body." }
  }

  return { ok: true, body: parsed as Record<string, unknown> }
}

export function parseRegistrationFields(body: Record<string, unknown>): RegisterFields {
  const walletAddress =
    typeof body.walletAddress === "string"
      ? toChecksumAddress(body.walletAddress)
      : null

  if (!walletAddress) {
    return {
      ok: false,
      error: "Enter a valid Ethereum address. Solana addresses are not accepted.",
    }
  }

  const socialHandle =
    typeof body.socialHandle === "string"
      ? body.socialHandle.trim().replace(/^@/, "")
      : ""

  if (!X_HANDLE.test(socialHandle)) {
    return { ok: false, error: "Please enter a valid X username." }
  }

  const submissionUrl =
    typeof body.submissionUrl === "string" ? body.submissionUrl.trim() : ""

  let cleanSubmissionUrl: string | null = null
  if (submissionUrl) {
    if (submissionUrl.length > 2048) {
      return { ok: false, error: "The submission link is too long." }
    }

    try {
      const parsedUrl = new URL(submissionUrl)
      if (
        parsedUrl.protocol !== "https:" ||
        !SUBMISSION_HOSTS.has(parsedUrl.hostname)
      ) {
        throw new Error("Invalid submission URL")
      }
      cleanSubmissionUrl = parsedUrl.toString()
    } catch {
      return { ok: false, error: "Please provide a valid X post link." }
    }
  }

  const turnstileToken =
    typeof body.turnstileToken === "string" ? body.turnstileToken.trim() : ""

  if (!turnstileToken || turnstileToken.length > 2048) {
    return { ok: false, error: "Please complete the security verification." }
  }

  return {
    ok: true,
    walletAddress,
    socialHandle,
    submissionUrl: cleanSubmissionUrl,
    turnstileToken,
  }
}

function isIpv4(value: string): boolean {
  const parts = value.split(".")
  if (parts.length !== 4) return false
  return parts.every((part) => {
    if (!/^[0-9]{1,3}$/.test(part)) return false
    const octet = Number(part)
    return octet >= 0 && octet <= 255 && String(octet) === part
  })
}

function isIpv6(value: string): boolean {
  if (!value.includes(":")) return false
  if (value.includes(".")) return false
  return /^[0-9a-f:]+$/i.test(value) && value.length <= 45
}

// Hosted Supabase documents cf-connecting-ip as the platform client IP.
// Do not fall back to x-forwarded-for. A missing or invalid value means
// the client IP is unknown.
export function clientIpFromHeaders(headers: Headers): string | null {
  const value = headers.get("cf-connecting-ip")?.trim() ?? ""
  if (!value || value.includes(",")) return null
  if (isIpv4(value) || isIpv6(value)) return value
  return null
}

export function registrationAllowedByRateLimit(value: unknown): boolean {
  return value === true
}
