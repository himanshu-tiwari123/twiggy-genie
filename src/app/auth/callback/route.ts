import { type NextRequest, NextResponse } from "next/server";
import { authClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const client = await authClient(true);
  let destination = "/login?error=callback";
  if (client && code) {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (!error && data.session) destination = "/account";
    else if (error?.code === "pkce_code_verifier_not_found") destination = "/login?error=browser";
    else if (error?.code === "flow_state_expired" || error?.code === "flow_state_not_found") {
      destination = "/login?error=expired";
    }
  } else if (request.nextUrl.searchParams.get("error_code") === "otp_expired") {
    destination = "/login?error=expired";
  }

  // Only allow fixed local destinations, even if the URL contains a next parameter.
  return new NextResponse(null, {
    status: 303,
    headers: { Location: destination, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
