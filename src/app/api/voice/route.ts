import { authClient } from "@/lib/supabase/server";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  if (!origin || (origin !== url.origin && origin !== process.env.SITE_URL &&
      origin !== url.protocol + "//" + request.headers.get("host"))) return fail("Invalid origin", 403);
  const client = await authClient(true);
  if (!client || !(await client.auth.getUser()).data.user) return fail("Please sign in.", 401);
  if (process.env.NEXT_PUBLIC_VOICE_PROVIDER !== "sarvam") return fail("Browser voice is active.", 404);
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) return fail("Voice is unavailable. Type instead.", 503);
  const headers = new Headers({ "api-subscription-key": key });
  const speak = request.headers.get("content-type")?.startsWith("application/json");
  let body: string | FormData;
  if (speak) {
    const input = await request.json().catch(() => null);
    if (typeof input?.text !== "string" || !input.text.trim() || input.text.length > 1200) {
      return fail("Invalid text.", 400);
    }
    headers.set("Content-Type", "application/json");
    body = JSON.stringify({
      text: input.text, language_code: /[\u0900-\u097F]/.test(input.text) ? "hi-IN" : "en-IN",
      model: "bulbul:v4-flash", speaker: "shubh_enhi_ads", output_audio_codec: "wav",
    });
  } else {
    if (Number(request.headers.get("content-length")) > 4_000_000) return fail("Clip too large.", 413);
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof File) || !file.size || file.size > 4_000_000 ||
      !/^audio\/(webm|mp4|ogg|wav)\b/.test(file.type)) return fail("Unsupported recording.", 400);
    body = new FormData();
    body.set("file", file);
    body.set("model", "saaras:v4");
    body.set("mode", "codemix");
  }
  const endpoint = speak ? "text-to-speech" : "speech-to-text";
  const res = await fetch("https://api.sarvam.ai/" + endpoint, {
    method:"POST", headers, body, signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (res?.status === 402) return fail("Sarvam has no credits left. Switch to browser voice.", 402);
  if (res?.status === 403 || res?.status === 401) return fail("Check the Sarvam API key.", 503);
  if (res?.status === 429) return fail("Voice limit reached. Try again later.", 429);
  if (!res?.ok) return fail("Voice unavailable. You can keep typing.", 503);
  const result = await res.json();
  const privateHeaders = { "Cache-Control": "private, no-store" };
  if (!speak && result.transcript) return Response.json({ transcript: result.transcript }, { headers: privateHeaders });
  if (speak && result.audios?.[0]) return new Response(Buffer.from(result.audios[0], "base64"), {
    headers: { ...privateHeaders, "Content-Type": "audio/wav" },
  });
  return fail("No speech detected.", 422);
}
