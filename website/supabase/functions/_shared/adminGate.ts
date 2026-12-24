// Authorization decision for founders-50-admin.
// The caller must already have a verified user id. This check does not
// read the request body. A non-admin is refused here even at aal2.
// An administrator must present aal2.
// founders-50-admin checks aal2 before the tst_admins lookup, so an
// aal1 caller is refused before any service-role query.

export type AdminGate =
  | { ok: true }
  | { ok: false; code: "forbidden" | "mfa" }

export function adminAuthorizationGate(input: {
  isAdmin: boolean
  aal: string | null | undefined
}): AdminGate {
  if (!input.isAdmin) {
    return { ok: false, code: "forbidden" }
  }

  if (input.aal !== "aal2") {
    return { ok: false, code: "mfa" }
  }

  return { ok: true }
}
