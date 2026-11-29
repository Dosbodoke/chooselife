import type { Database } from "./database.types.ts";
import { createClient } from "@supabase";
import { requireSupabaseApiKey } from "./supabase-api-keys.ts";

export const supabaseAdmin = createClient<Database>(
  Deno.env.get("SUPABASE_URL") ?? "",
  requireSupabaseApiKey("secret"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);
