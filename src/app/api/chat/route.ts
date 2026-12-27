import { chat, chatInput, type ChatEvent } from "@/agent/genie";
import { customer } from "../restaurants/handler";

export const maxDuration = 120;

export async function POST(request: Request) {
  // Public evaluation tokens can use MCP but cannot spend the app's Gemini quota.
  if (request.headers.has("authorization") || !request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Please use the signed-in web app." }, { status: 403 });
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin && origin !== process.env.SITE_URL &&
      origin !== new URL(request.url).protocol + "//" + request.headers.get("host")) {
    return Response.json({ error: "Untrusted origin." }, { status: 403 });
  }
  const profile = await customer(request);
  if (!profile || profile === "incomplete") {
    return Response.json({ error: "Sign in and save your preferences first." }, { status: 401 });
  }
  const input = chatInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "Please shorten your message." }, { status: 400 });
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    return Response.json({ error: "Gemini is not configured." }, { status: 503 });
  }
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (!request.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        await chat(profile, input.data, send, request.signal);
      } catch (error) {
        const quota = error instanceof Error && "statusCode" in error && error.statusCode === 429;
        send({ type:"error", text: quota ? "Gemini is rate limited. Try again later."
          : "I couldn’t finish that. Check your cart and orders before trying again." });
      } finally {
        if (!request.signal.aborted) controller.close();
      }
    },
  });
  return new Response(body, { headers: {
    "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "private, no-store",
  } });
}
