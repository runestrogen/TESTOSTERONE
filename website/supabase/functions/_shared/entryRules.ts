// Entry checks shared by the admin edge function.
// The database function apply_tst_admin_entry repeats the shape check.
// EIP-55 checksum validation lives in ethereumAddress.ts.

import { toChecksumAddress } from "./ethereumAddress.ts"
export const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/
export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const ENTRY_STATUSES = new Set(["pending", "eligible", "rejected"])
const VERIFICATION_STATUSES = new Set(["pending", "verified", "rejected"])
const UPDATE_FIELDS = [
  "status",
  "x_liked_status",
  "x_followed_status",
  "x_reposted_status",
  "x_wallet_commented_status",
  "discord_joined_status",
  "notes",
] as const

const VERIFICATION_FIELDS = new Set([
  "x_liked_status",
  "x_followed_status",
  "x_reposted_status",
  "x_wallet_commented_status",
  "discord_joined_status",
])

const SUBMISSION_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
])

export type AdminAction = "list" | "create" | "update" | "delete" | "correct_wallet"

export type AdminRequest =
  | { ok: true; action: AdminAction; payload: Record<string, string | null> }
  | { ok: false; code: "invalid" }

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

export function cleanHandle(value: string): string {
  return value.trim().replace(/^@/, "")
}

export function submissionUrlProblem(value: string): boolean {
  if (!value) return false
  if (value.length > 2048) return true

  try {
    const url = new URL(value)
    return url.protocol !== "https:" || !SUBMISSION_HOSTS.has(url.hostname)
  } catch {
    return true
  }
}

function notesProblem(value: string): boolean {
  return value.length > 2000
}

export function validateAdminRequest(body: unknown): AdminRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, code: "invalid" }
  }

  const record = body as Record<string, unknown>
  const action = record.action

  if (action === "list") {
    return { ok: true, action, payload: {} }
  }

  if (action === "create") {
    const walletAddress = toChecksumAddress(cleanString(record.walletAddress))
    const socialHandle = cleanHandle(cleanString(record.socialHandle))
    const submissionUrl = cleanString(record.submissionUrl)
    const notes = cleanString(record.notes)

    if (!walletAddress) {
      return { ok: false, code: "invalid" }
    }

    if (!X_HANDLE.test(socialHandle)) {
      return { ok: false, code: "invalid" }
    }

    if (submissionUrlProblem(submissionUrl) || notesProblem(notes)) {
      return { ok: false, code: "invalid" }
    }

    return {
      ok: true,
      action,
      payload: {
        walletAddress,
        socialHandle,
        submissionUrl,
        notes,
      },
    }
  }

  if (action !== "update" && action !== "delete" && action !== "correct_wallet") {
    return { ok: false, code: "invalid" }
  }

  const entryId = cleanString(record.entryId).toLowerCase()

  if (!UUID_PATTERN.test(entryId)) {
    return { ok: false, code: "invalid" }
  }

  if (action === "delete") {
    return { ok: true, action, payload: { entryId } }
  }

  if (action === "correct_wallet") {
    const walletAddress = toChecksumAddress(cleanString(record.walletAddress))

    if (!walletAddress) {
      return { ok: false, code: "invalid" }
    }

    return { ok: true, action, payload: { entryId, walletAddress } }
  }

  const payload: Record<string, string | null> = { entryId }
  let changes = 0

  for (const field of UPDATE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) continue

    const value = record[field]

    if (field === "notes") {
      if (typeof value !== "string") return { ok: false, code: "invalid" }
      const notes = value.trim()
      if (notesProblem(notes)) return { ok: false, code: "invalid" }
      payload.notes = notes
      changes += 1
      continue
    }

    if (typeof value !== "string") return { ok: false, code: "invalid" }

    const allowed = field === "status" ? ENTRY_STATUSES : VERIFICATION_STATUSES

    if (field !== "status" && !VERIFICATION_FIELDS.has(field)) {
      return { ok: false, code: "invalid" }
    }

    if (!allowed.has(value)) return { ok: false, code: "invalid" }

    payload[field] = value
    changes += 1
  }

  if (changes === 0) return { ok: false, code: "invalid" }

  return { ok: true, action, payload }
}
