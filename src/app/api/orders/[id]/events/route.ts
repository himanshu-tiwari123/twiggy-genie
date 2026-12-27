import { z } from "zod";
import { customer } from "../../../restaurants/handler";
import { orderProgress } from "@/services/orders";

export const maxDuration = 60;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const profile = await customer(request);
  if (!profile || profile === "incomplete") return new Response(null, { status: 401 });
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return new Response(null, { status: 400 });
  const read = () => orderProgress(profile.id, id.data);
  const initial = await read();
  if (!initial) return new Response(null, { status: 404 });

  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  function stop() {
    stopped = true;
    clearTimeout(timer);
    request.signal.removeEventListener("abort", stop);
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      const started = Date.now();
      let last = "";
      request.signal.addEventListener("abort", stop, { once: true });
      function close() {
        if (stopped) return;
        stop();
        controller.close();
      }
      function send(update: typeof initial) {
        if (stopped || request.signal.aborted) return stop();
        if (!update) return close();
        const changed = update.status !== last;
        last = update.status;
        const frame = changed ? "retry: 1500\ndata: " + JSON.stringify(update) + "\n\n" : ": keep-alive\n\n";
        controller.enqueue(encoder.encode(frame));
        // EventSource reconnects on an ordinary stream rotation and authenticates again.
        if (last === "DELIVERED" || last === "CANCELLED" || Date.now() - started >= 45000) return close();
        timer = setTimeout(async () => {
          try { send(await read()); } catch { close(); }
        }, 4000);
      }
      send(initial);
    },
    cancel: stop,
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "private, no-cache, no-store, no-transform",
    "X-Accel-Buffering": "no",
  } });
}
