export function authConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) return null;
  if (!key?.startsWith("sb_publishable_")) return null;
  return { url: new URL(url).origin, key };
}

// Use a trusted app origin rather than a host supplied by a request.
export function appOrigin() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return new URL(process.env.SITE_URL || (host ? "https://" + host : "http://localhost:3000")).origin;
}

export function callbackUrl() {
  return new URL("/auth/callback", appOrigin()).href;
}

export async function googleEnabled() {
  if (process.env.ENABLE_GOOGLE !== "true") return false;
  const config = authConfig();
  if (!config) return false;
  try {
    const response = await fetch(config.url + "/auth/v1/settings", {
      headers: { apikey: config.key },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return response.ok && (await response.json()).external?.google === true;
  } catch {
    // Email login remains available if the settings endpoint is unreachable.
    return false;
  }
}
