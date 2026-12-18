
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { toChecksumAddress } from "../_shared/ethereumAddress.ts";

const ALLOWED_HOSTNAMES = new Set([
  "localhost",
  "testosteronecoin.shop",
]);

const ALLOWED_ORIGINS = new Set([
  "http://localhost:5173",
  "https://testosteronecoin.shop",
]);

function corsHeaders(origin: string | null) {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  });

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  origin: string | null = null,
) {
  return Response.json(body, {
    status,
    headers: corsHeaders(origin),
  });
}
async function hashIpAddress(
  ipAddress: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder()

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
                                            { name: "HMAC", hash: "SHA-256" },
                                            false,
                                            ["sign"],
  )

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(ipAddress),
  )

  return Array.from(new Uint8Array(signature))
  .map((byte) => byte.toString(16).padStart(2, "0"))
  .join("")
}
export default {
  fetch: withSupabase(
    { auth: "publishable" },
    async (req, ctx) => {
      const origin = req.headers.get("origin");

      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return jsonResponse(
          { error: "This website is not permitted to register." },
          403,
          origin,
        );
      }

      if (req.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(origin),
        });
      }

      if (req.method !== "POST") {
        return jsonResponse(
          { error: "Method not allowed." },
          405,
          origin,
        );
      }

      const contentLength = Number(
        req.headers.get("content-length") ?? "0",
      );

      if (contentLength > 8192) {
        return jsonResponse(
          { error: "Request is too large." },
          413,
          origin,
        );
      }

      let body: Record<string, unknown>;

      try {
        body = await req.json();
      } catch {
        return jsonResponse(
          { error: "Invalid request body." },
          400,
          origin,
        );
      }

      const walletAddress =
      typeof body.walletAddress === "string"
      ? toChecksumAddress(body.walletAddress)
      : null;

      const socialHandle =
      typeof body.socialHandle === "string"
      ? body.socialHandle.trim().replace(/^@/, "")
      : "";

      const submissionUrl =
      typeof body.submissionUrl === "string"
      ? body.submissionUrl.trim()
      : "";

      const turnstileToken =
      typeof body.turnstileToken === "string"
      ? body.turnstileToken.trim()
      : "";

      if (!walletAddress) {
        return jsonResponse(
          { error: "Enter a valid Ethereum address. Solana addresses are not accepted." },
          400,
          origin,
        );
      }

      if (!/^[A-Za-z0-9_]{1,15}$/.test(socialHandle)) {
        return jsonResponse(
          { error: "Please enter a valid X username." },
          400,
          origin,
        );
      }

      let cleanSubmissionUrl: string | null = null;

      if (submissionUrl) {
        if (submissionUrl.length > 2048) {
          return jsonResponse(
            { error: "The submission link is too long." },
            400,
            origin,
          );
        }

        try {
          const parsedUrl = new URL(submissionUrl);

          const allowedUrlHosts = new Set([
            "x.com",
            "www.x.com",
            "twitter.com",
            "www.twitter.com",
          ]);

          if (
            parsedUrl.protocol !== "https:" ||
            !allowedUrlHosts.has(parsedUrl.hostname)
          ) {
            throw new Error("Invalid submission URL");
          }

          cleanSubmissionUrl = parsedUrl.toString();
        } catch {
          return jsonResponse(
            { error: "Please provide a valid X post link." },
            400,
            origin,
          );
        }
      }

      if (!turnstileToken || turnstileToken.length > 2048) {
        return jsonResponse(
          { error: "Please complete the security verification." },
          400,
          origin,
        );
      }

      const turnstileSecret = Deno.env.get(
        "TURNSTILE_SECRET_KEY",
      );

      if (!turnstileSecret) {
        console.error("Turnstile secret is not configured.");

        return jsonResponse(
          { error: "Registration is temporarily unavailable." },
          500,
          origin,
        );
      }

      const verificationData = new URLSearchParams();
      verificationData.set("secret", turnstileSecret);
      verificationData.set("response", turnstileToken);

      let verification: {
        success?: boolean;
        hostname?: string;
      };

      try {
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

        verification = await verificationResponse.json();
      } catch {
        console.error("Turnstile verification service unavailable.");

        return jsonResponse(
          { error: "Security verification is temporarily unavailable." },
          503,
          origin,
        );
      }

      if (
        verification.success !== true ||
        !verification.hostname ||
        !ALLOWED_HOSTNAMES.has(verification.hostname)
      ) {
        return jsonResponse(
          { error: "Security verification failed. Please try again." },
          403,
          origin,
        );
      }
      // Rate limit verified registration attempts.
      const rateLimitSecret = Deno.env.get(
        "RATE_LIMIT_HMAC_SECRET",
      )

      const forwardedFor = req.headers.get("x-forwarded-for")
      const clientIp = forwardedFor?.split(",")[0]?.trim()

      if (!rateLimitSecret || !clientIp) {
        console.error("Rate limiter configuration or client IP unavailable.")

        return jsonResponse(
          { error: "Registration is temporarily unavailable." },
          503,
          origin,
        )
      }

      let ipHash: string

      try {
        ipHash = await hashIpAddress(clientIp, rateLimitSecret)
      } catch {
        console.error("Unable to hash client IP.")

        return jsonResponse(
          { error: "Registration is temporarily unavailable." },
          503,
          origin,
        )
      }

      const { data: withinRateLimit, error: rateLimitError } =
      await ctx.supabaseAdmin.rpc(
        "check_founders50_rate_limit",
        { p_ip_hash: ipHash },
      )

      if (rateLimitError) {
        console.error("Rate limiter database error:", rateLimitError.code)

        return jsonResponse(
          { error: "Registration is temporarily unavailable." },
          503,
          origin,
        )
      }

      if (withinRateLimit !== true) {
        return jsonResponse(
          {
            error: "Too many registration attempts. Please try again later.",
          },
          429,
          origin,
        )
      }
      const { data, error } = await ctx.supabaseAdmin
      .from("giveaway_entries")
      .insert({
        wallet_address: walletAddress,
        social_handle: socialHandle,
        submission_url: cleanSubmissionUrl,
        status: "pending",
      })
      .select("id")
      .single();

      if (error) {
        if (error.code === "23505") {
          return jsonResponse(
            { error: "This wallet address has already registered." },
            409,
            origin,
          );
        }

        console.error(
          "Founders 50 registration database error:",
          error.code,
        );

        return jsonResponse(
          {
            error:
            "We could not complete your registration. Please try again.",
          },
          500,
          origin,
        );
      }

      if (!data?.id) {
        return jsonResponse(
          {
            error:
            "We could not complete your registration. Please try again.",
          },
          500,
          origin,
        );
      }

      return jsonResponse(
        {
          success: true,
          message: "Your registration has been received.",
        },
        201,
        origin,
      );
    },
  ),
};
