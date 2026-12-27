"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChatEvent } from "@/agent/genie";
import { api, type Cart } from "../order/api";
import { Voice } from "./voice";

type Turn = { role: "user" | "assistant"; content: string; tools: string[] };
type Review = { id: string; second: boolean };
const examples = ["Find spicy vegetarian food under ₹300", "What can I get in 30 minutes?", "Show me my cart"];

export function GenieChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [cart, setCart] = useState<Cart>();
  const [review, setReview] = useState<Review>();
  const [order, setOrder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    let active = true;
    api<Cart>("cart").then(data => {
      if (active && !started.current) setCart(data);
    }).catch(() => {
      if (active && !started.current) setError("Check that you’re signed in and your preferences are saved.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, review]);

  async function submit(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    started.current = true;
    setBusy(true);
    setError("");
    setDraft("");
    setReview(undefined);
    const history = turns.filter(t => t.content).slice(-10)
      .map(t => ({ role: t.role, content: t.content.slice(0, 2000) }));
    const conversation: Turn[] = [...turns, { role:"user", content:text, tools:[] }];
    const answer: Turn = { role:"assistant", content:"", tools:[] };
    const render = () => setTurns([...conversation, { ...answer, tools: [...answer.tools] }]);
    render();
    function receive(event: ChatEvent) {
      switch (event.type) {
        case "text": answer.content += event.text; break;
        case "tool": answer.tools.push(event.name); break;
        case "cart": setCart(event.cart); break;
        case "preview": setReview(event); break;
        case "placed":
          setOrder(event.id);
          answer.content += " Order ID: " + event.id;
          setCart(current => current && { ...current, restaurant:null, items:[], total:0 });
          break;
        case "error": setError(event.text); break;
      }
      render();
    }

    try {
      const res = await fetch("/api/chat", {
        method:"POST", headers: { "Content-Type":"application/json" },
        body: JSON.stringify({ text, history, confirmation_id: review?.id }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        setError(data?.error || "Unable to start chat.");
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (pending + value).split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) if (line) receive(JSON.parse(line));
      }
    } catch {
      setError("Connection interrupted. Check My orders before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_310px]">
      <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-green-900/10 bg-white shadow-sm">
        <div className="flex items-center gap-3 border-b border-green-950/10 p-5">
          <span className="rounded-2xl bg-orange-100 px-3 py-2 text-xl text-orange-700">✦</span>
          <div><h1 className="font-bold">Genie</h1><p className="text-xs text-green-800">Food assistant · {cart?.city ?? "Twiggy"}</p></div>
        </div>
        <div ref={log} role="log" className="h-[52dvh] space-y-5 overflow-y-auto p-5">
          {!turns.length && <div className="py-6">
            <h2 className="text-3xl font-bold tracking-tight">What are you craving?</h2>
            <p className="mt-2 mb-6 text-sm">Tell me a dish, a budget, or how soon you want to eat.</p>
            {examples.map(example => <button key={example} onClick={() => submit(example)}
              className="my-2 block cursor-pointer rounded-2xl border border-green-900/20 px-4 py-3 text-left text-sm hover:bg-orange-50">{example} ↗</button>)}
          </div>}
          {turns.map((turn, index) => <div key={index} className={turn.role === "user"
            ? "ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-green-950 px-4 py-3 text-white" : "max-w-[94%]"}>
            {turn.tools.length > 0 && <details className="mb-2 text-xs text-green-800">
              <summary className="cursor-pointer">{turn.tools.length} tool calls · {turn.tools.at(-1)?.replaceAll("_"," ")}</summary>
              <ol className="mt-1 list-inside list-decimal font-mono">{turn.tools.map((t,i) => <li key={i}>{t}</li>)}</ol>
            </details>}
            <p className="whitespace-pre-wrap break-words">{turn.content || (busy && index === turns.length-1 ? "Working…" : "")}</p>
          </div>)}
        </div>
        {error && <p role="alert" className="mx-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{error} <Link href="/account" className="underline">Account</Link></p>}
        <form className="m-4 flex items-center gap-2 rounded-2xl border border-green-900/25 p-2" onSubmit={e => {e.preventDefault(); void submit(draft);}}>
          <input aria-label="Message Genie" className="min-w-0 flex-1 p-2 outline-green-800" placeholder="Ask Genie…" value={draft}
            onChange={e => setDraft(e.target.value)} maxLength={1200} />
          <button disabled={busy || !draft.trim()} className="cursor-pointer rounded-xl bg-orange-700 px-4 py-3 font-bold text-white disabled:opacity-50">Send ↑</button>
        </form>
        <Voice disabled={busy} reply={turns.at(-1)?.content ?? ""}
          onText={text => setDraft(current => (current + " " + text).trim())} />
      </section>
      <aside className="self-start rounded-3xl border border-green-900/10 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold">{review ? "Review your order" : "Your cart"}</h2>
        <p className="mt-2 text-sm">{cart?.restaurant || "Your picks will appear here."}</p>
        {cart?.items.map(i => <div key={i.dish_id} className="my-4 flex justify-between gap-2 text-sm">
          <span>{i.quantity} × {i.name}</span><strong>₹{i.subtotal}</strong>
        </div>)}
        <div className="my-4 flex justify-between border-t border-green-900/10 pt-4 font-bold"><span>Total</span><span>₹{cart?.total ?? 0}</span></div>
        {cart?.blocked && <p role="alert">{cart.blocked}</p>}
        {review && <div className="space-y-3">
          <p className="text-sm">{review.second ? "Over ₹2,000. Confirm this total again?" : "Place this simulated order?"}</p>
          <button className="w-full cursor-pointer rounded-xl bg-green-950 p-3 font-bold text-white" disabled={busy} onClick={() => submit("yes")}>
            {review.second ? "Confirm again" : "Yes, place order"} · ₹{cart?.total}
          </button>
          <button className="w-full cursor-pointer underline" disabled={busy} onClick={() => submit("no")}>No, keep editing</button>
        </div>}
        {order && <Link className="my-3 block font-bold text-orange-800 underline" href="/order">Track my order →</Link>}
        <p className="mt-5 text-xs">Demo only · No charges or real deliveries</p>
      </aside>
    </div>
  );
}
