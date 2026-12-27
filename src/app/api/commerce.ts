import { z } from "zod";
import { CommerceError } from "@/services/cart";
import { customer } from "./restaurants/handler";

export async function commerce(request: Request, run: (id: string) => Promise<unknown>) {
  try {
    const origin = request.headers.get("origin");
    if (request.method !== "GET" && origin && origin !== new URL(request.url).origin &&
        origin !== new URL(request.url).protocol + "//" + request.headers.get("host")) {
      throw new CommerceError("Cross-origin request denied", 403);
    }
    const profile = await customer(request);
    if (!profile) throw new CommerceError("Sign in or supply a valid token", 401);
    if (profile === "incomplete") throw new CommerceError("Save preferences first", 409);
    return Response.json(await run(profile.id), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof CommerceError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return Response.json({ error: "Check the request fields and confirmation." }, { status: 400 });
    }
    if (error instanceof Error && "code" in error &&
        ["CONNECT_TIMEOUT", "CONNECTION_CLOSED", "ECONNRESET", "ETIMEDOUT"].includes(String(error.code))) {
      return Response.json({ error: "Connection interrupted. Refresh to check your cart and orders." }, { status: 503 });
    }
    throw error;
  }
}
