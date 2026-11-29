export function readSupabaseApiKey(
  kind: "secret" | "publishable",
  name = "default",
): string | undefined {
  const variable = kind === "secret"
    ? "SUPABASE_SECRET_KEYS"
    : "SUPABASE_PUBLISHABLE_KEYS";
  try {
    const keys: Record<string, unknown> | null = JSON.parse(
      Deno.env.get(variable) ?? "{}",
    );
    const key = keys?.[name];
    return typeof key === "string" && key.startsWith(`sb_${kind}_`)
      ? key
      : undefined;
  } catch {
    console.error(`${variable} is not valid JSON`);
    return undefined;
  }
}

export function requireSupabaseApiKey(kind: "secret" | "publishable"): string {
  const key = readSupabaseApiKey(kind);
  if (!key) {
    throw new Error(`Missing the default Supabase ${kind} API key`);
  }
  return key;
}
