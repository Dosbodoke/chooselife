import type { Database } from "./database.types.ts";
import { createClient } from "@supabase";
import { requireSupabaseApiKey } from "./supabase-api-keys.ts";

export function createSupabaseClient(authorization = "") {
  return createClient<Database>(
    Deno.env.get("SUPABASE_URL") ?? "",
    requireSupabaseApiKey("publishable"),
    {
      global: {
        headers: { Authorization: authorization },
      },
    },
  );
}
