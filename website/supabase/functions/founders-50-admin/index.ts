import "@supabase/functions-js/edge-runtime.d.ts";
import { fromSupabaseUrl, withSupabase } from "@supabase/server";
import { handleFoundersAdmin } from "../_shared/adminHandler.ts";

function projectUrlFromEnv(): string {
  const value = Deno.env.get("SUPABASE_URL")?.trim() ?? "";

  if (!value) {
    throw new Error("SUPABASE_URL is not configured");
  }

  return value;
}

const PROJECT_URL = projectUrlFromEnv();

export default {
  fetch: withSupabase(
    {
      auth: "user",
      audience: "authenticated",
      issuer: fromSupabaseUrl(PROJECT_URL),
    },
    async (req, ctx) => {
      return await handleFoundersAdmin(req, {
        userClaims: ctx.userClaims as { id?: string; sub?: string } | null,
        jwtClaims: ctx.jwtClaims as { aal?: string } | null,
        lookupAdmin: async (userId) => {
          const { data, error } = await ctx.supabaseAdmin
            .from("tst_admins")
            .select("user_id")
            .eq("user_id", userId)
            .maybeSingle();
          return { data, error };
        },
        applyAdmin: async (action, payload) => {
          const { data, error } = await ctx.supabase.rpc(
            "apply_tst_admin_entry",
            {
              p_action: action,
              p_payload: payload,
            },
          );
          return { data, error };
        },
      });
    },
  ),
};
