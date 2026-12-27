import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { mcpIdentity } from "@/mcp/identity";
import { createGenieServer } from "@/mcp/server";
import { appOrigin } from "@/lib/supabase/config";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== appOrigin()) {
    return Response.json({ error: "Untrusted origin" }, { status: 403 });
  }
  const customer = await mcpIdentity(request.headers.get("authorization"));
  if (!customer) {
    return Response.json({ error: "A valid user token and profile are required." },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }

  // Each request has its own identity and transport. No shared user state.
  const server = createGenieServer(customer);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } finally {
    await server.close();
  }
}

// Stateless mode has no long-lived event stream or session to delete.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
