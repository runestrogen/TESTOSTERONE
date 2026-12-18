import "@supabase/functions-js/edge-runtime.d.ts";
import { fromSupabaseUrl, withSupabase } from "@supabase/server";
import { validateAdminRequest } from "../_shared/entryRules.ts";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:5173",
  "https://testosteronecoin.shop",
]);

const PROJECT_URL = "https://ykjbcprljdtbqzqlxppc.supabase.co";

const STATUS_BY_CODE: Record<string, number> = {
  forbidden: 403,
  invalid: 400,
  duplicate: 409,
  not_found: 404,
  not_eligible: 409,
  in_use: 409,
  mfa: 403,
  unavailable: 503,
};

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
) {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  });

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return Response.json(body, { status, headers });
}

function failure(code: string, origin: string | null) {
  return jsonResponse(
    { ok: false, code },
    STATUS_BY_CODE[code] ?? 400,
    origin,
  );
}

export default {
  fetch: withSupabase(
    {
      auth: "user",
      audience: "authenticated",
      issuer: fromSupabaseUrl(PROJECT_URL),
    },
    async (req, ctx) => {
      const origin = req.headers.get("origin");

      if (req.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: jsonResponse({}, 204, origin).headers,
        });
      }

      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return failure("forbidden", origin);
      }

      if (req.method !== "POST") {
        return failure("invalid", origin);
      }

      const contentLength = Number(req.headers.get("content-length") ?? "0");

      if (contentLength > 16384) {
        return failure("invalid", origin);
      }

      const claims = ctx.userClaims as { id?: string; sub?: string } | null;
      const adminUserId = claims?.id ?? claims?.sub ?? "";

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
          .test(adminUserId)
      ) {
        return failure("forbidden", origin);
      }

      let body: unknown;

      try {
        const reader = req.body?.getReader();

        if (!reader) {
          return failure("invalid", origin);
        }

        const chunks: Uint8Array[] = [];
        let total = 0;

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          total += value.byteLength;

          if (total > 16384) {
            await reader.cancel();
            return failure("invalid", origin);
          }

          chunks.push(value);
        }

        const raw = new TextDecoder().decode(
          await new Blob(chunks).arrayBuffer(),
        );
        body = JSON.parse(raw);
      } catch {
        return failure("invalid", origin);
      }

      const request = validateAdminRequest(body);

      if (!request.ok) {
        return failure(request.code, origin);
      }

      const { data: adminRow, error: adminError } = await ctx.supabaseAdmin
        .from("tst_admins")
        .select("user_id")
        .eq("user_id", adminUserId)
        .maybeSingle();

      if (adminError) {
        console.error("founders-50-admin admin lookup failed", adminError.code);
        return failure("unavailable", origin);
      }

      if (!adminRow) {
        return failure("forbidden", origin);
      }

      const tokenClaims = ctx.jwtClaims as { aal?: string } | null;

      if (tokenClaims?.aal !== "aal2") {
        return failure("mfa", origin);
      }

      const { data, error } = await ctx.supabaseAdmin.rpc(
        "apply_tst_admin_entry",
        {
          p_admin_user_id: adminUserId,
          p_action: request.action,
          p_payload: request.payload,
        },
      );

      if (error) {
        console.error("founders-50-admin rpc failed", error.code);
        return failure("unavailable", origin);
      }

      const result = data as { ok?: boolean; code?: string } | null;
      const code = result?.code ?? "unavailable";

      if (!result || result.ok !== true) {
        return failure(
          Object.prototype.hasOwnProperty.call(STATUS_BY_CODE, code)
            ? code
            : "unavailable",
          origin,
        );
      }

      if (request.action === "list") {
        const entries = Array.isArray(
          (data as { entries?: unknown }).entries,
        )
          ? (data as { entries: unknown[] }).entries
          : [];

        return jsonResponse({ ok: true, entries }, 200, origin);
      }

      return jsonResponse({ ok: true }, 200, origin);
    },
  ),
};
