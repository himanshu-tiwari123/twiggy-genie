import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const config = authConfig();
  if (!config) return NextResponse.next();

  const updates = new NextResponse();
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, sameSite: "lax" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value, options } of changes) {
          request.cookies.set(name, value);
          updates.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) updates.headers.set(name, value);
      },
    },
  });

  await supabase.auth.getClaims();
  const response = NextResponse.next({ request });
  for (const cookie of updates.cookies.getAll()) response.cookies.set(cookie);
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = updates.headers.get(name);
    if (value) response.headers.set(name, value);
  }
  return response;
}

export const config = { matcher: ["/", "/login", "/account/:path*"] };
