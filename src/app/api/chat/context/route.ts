import { customer } from "../../restaurants/handler";
import { activeOrderIds, usualDish } from "@/services/orders";
import { usualOutput } from "@/mcp/schemas";

export async function GET(request: Request) {
  const profile = await customer(request);
  if (!profile || profile === "incomplete") return new Response(null, { status: 401 });
  const [active, usual] = await Promise.all([activeOrderIds(profile.id), usualDish(profile)]);
  return Response.json({ active, ...usualOutput.parse(usual) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
