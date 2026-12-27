import { createClient } from "@supabase/supabase-js";
import { authConfig } from "../lib/supabase/config.ts";
import { evalSchema } from "../lib/profile.ts";
import { evalIdentity } from "../services/eval-token.ts";

export async function mcpIdentity(header: string | null) {
  const token = header?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return null;
  if (/^[a-f0-9]{64}$/.test(token)) return evalIdentity(header);
  const config = authConfig();
  if (!config || token.split(".").length !== 3) return null;

  // A browser session and a judge's token use the same profile shape.
  const client = createClient(config.url, config.key, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return null;
  const { data } = await client.from("profiles")
    .select("id, diet, city, budget, allergens").eq("user_id", user.id).maybeSingle();
  if (!data) return null;
  const { id, ...profile } = data;
  return { id: String(id), ...evalSchema.parse(profile) };
}
