import { evalSchema } from "@/lib/profile";
import { createEvalToken } from "@/services/eval-token";

export async function POST(request: Request) {
  const input = evalSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "Invalid profile", issues: input.error.issues }, { status: 400 });
  }
  const token = await createEvalToken(input.data);
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
