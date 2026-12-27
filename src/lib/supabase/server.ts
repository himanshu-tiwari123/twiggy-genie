import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authConfig } from "./config";

export async function authClient(writable = false) {
  const jar = await cookies();
  const config = authConfig();
  if (!config) return null;

  return createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, sameSite: "lax" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes) {
        // Server Actions can write cookies. During page rendering proxy.ts handles refresh.
        if (!writable) return;
        for (const { name, value, options } of changes) jar.set(name, value, options);
      },
    },
  });
}
