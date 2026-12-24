import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { handleFoundersRegistration } from "../_shared/registerHandler.ts";

async function hashIpAddress(
  ipAddress: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(ipAddress),
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTurnstile(token: string, secret: string) {
  const verificationData = new URLSearchParams();
  verificationData.set("secret", secret);
  verificationData.set("response", token);

  const verificationResponse = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: verificationData,
    },
  );

  if (!verificationResponse.ok) {
    throw new Error("Cloudflare verification request failed");
  }

  return await verificationResponse.json();
}

export default {
  fetch: withSupabase(
    { auth: "publishable" },
    async (req, ctx) => {
      return await handleFoundersRegistration(req, {
        turnstileSecret: Deno.env.get("TURNSTILE_SECRET_KEY"),
        rateLimitSecret: Deno.env.get("RATE_LIMIT_HMAC_SECRET"),
        verifyTurnstile,
        hashIp: hashIpAddress,
        checkRateLimit: async (ipHash) => {
          const { data, error } = await ctx.supabaseAdmin.rpc(
            "check_founders50_rate_limit",
            { p_ip_hash: ipHash },
          );
          if (error) {
            console.error("Rate limiter database error:", error.code);
          }
          return { data, error };
        },
        submitEntry: async (fields) => {
          const { data, error } = await ctx.supabaseAdmin.rpc(
            "submit_tst_entry",
            {
              p_wallet_address: fields.walletAddress,
              p_social_handle: fields.socialHandle,
              p_submission_url: fields.submissionUrl,
            },
          );
          if (error && error.code !== "23505") {
            console.error(
              "Founders 50 registration database error:",
              error.code,
            );
          }
          return { data, error };
        },
      });
    },
  ),
};
