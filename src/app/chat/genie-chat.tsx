"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UsualDish } from "@/mcp/schemas";
import { LiveOrder } from "./live-order";
import type { ChatEvent } from "@/agent/genie";
import { api, type Cart } from "../order/api";
import { Voice } from "./voice";
import { Icon } from "../brand";

type Turn = { role: "user" | "assistant"; content: string; tools: string[]; orderId?: string };
type Review = { id: string; second: boolean };
const examples = [
  ["leaf", "Spicy & vegetarian", "Find spicy vegetarian food under ₹300"],
  ["clock", "In a hurry", "What can I get in 30 minutes?"],
  ["spark", "Sweet tooth", "Show me desserts under ₹200"],
] as const;

export function GenieChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [cart, setCart] = useState<Cart>();
  const [review, setReview] = useState<Review>();
  const [tracked, setTracked] = useState<string[]>([]);
  const [usual, setUsual] = useState<UsualDish | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const refreshContext = useCallback(() => {
    void api<{active: string[]; dish: UsualDish | null}>("chat/context").then(data => {
      setUsual(data.dish);
      setTracked(current => [...new Set([...data.active, ...current])].slice(0, 3));
    }).catch(() => setUsual(null));
  }, []);

  useEffect(() => {
    refreshContext();
    window.addEventListener("focus", refreshContext);
    return () => window.removeEventListener("focus", refreshContext);
  }, [refreshContext]);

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
    if (log.current && turns.length) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, review]);

  async function submit(raw: string, usualDishId?: string) {
    const text = raw.trim();
    if (!text || busy) return;
    started.current = true;
    setBusy(true);
    setError("");
    setDraft("");
    setReview(undefined);
    const history = turns.filter(t => t.content).slice(-10)
      .map(t => ({ role: t.role, content: (t.content + (t.orderId ? " Order ID: " + t.orderId : "")).slice(0, 2000) }));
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
          answer.orderId = event.id;
          setTracked(current => [event.id, ...current.filter(id => id !== event.id)].slice(0, 3));
          setCart(current => current && { ...current, restaurant:null, items:[], total:0 });
          break;
        case "error": setError(event.text); break;
      }
      render();
    }

    try {
      const res = await fetch("/api/chat", {
        method:"POST", headers: { "Content-Type":"application/json" },
        body: JSON.stringify({ text, history, confirmation_id: review?.id, usual_dish_id: usualDishId }),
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
    <div className="desk">
      <section className="conversation">
        <div className="chat-bar">
          <span className="avatar"><Icon name="spark"/></span>
          <div><h1>Genie</h1><p>{busy ? "Checking your request…" : "AI food assistant"}</p></div>
          {cart && <Link href="/account"><Icon name="pin"/>{cart.city}</Link>}
          <a className="cart-jump" href="#basket"><Icon name="bag"/>₹{cart?.total ?? 0}</a>
        </div>
        {tracked.length > 0 && <div className="live-orders">
          {tracked.map(id => <LiveOrder key={id} id={id} finished={refreshContext}/>)}
        </div>}
        <div ref={log} role="log" className="chat-log space-y-5">
          {!turns.length && <div>
            <div className="feast welcome"><h2>What are you<br/><em>craving?</em></h2>
              <p>Tell me a dish, a budget or a delivery time.</p></div>
            {usual && cart && !cart.items.length && <div className="usual">
              <div><span className="eyebrow">{usual.times > 1 ? "Your usual" : "Order again"}</span>
                <strong>{usual.name}</strong>
                <small>{usual.restaurant} · ₹{usual.price} each</small>
              </div>
              <button disabled={busy} onClick={() => submit("Add my usual", usual.dish_id)}>+ Add one</button>
            </div>}
            <div className="eyebrow prompts-title">Try asking Genie</div>
            <div className="prompts">{examples.map(([icon,title,example]) => <button key={example} onClick={() => submit(example)}>
              <Icon name={icon}/><strong>{title}</strong><small>{example}</small></button>)}</div>
          </div>}
          {turns.map((turn, index) => <div key={index} className={turn.role === "user"
            ? "ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-green-950 px-4 py-3 text-white" : "reply max-w-[94%]"}>
            {turn.tools.length > 0 && <details className="mb-2 text-xs text-green-800">
              <summary className="cursor-pointer">{turn.tools.length} tool {turn.tools.length === 1 ? "call" : "calls"} · {turn.tools.at(-1)?.replaceAll("_"," ")}</summary>
              <ol className="mt-1 list-inside list-decimal font-mono">{turn.tools.map((t,i) => <li key={i}>{t}</li>)}</ol>
            </details>}
            <p className="whitespace-pre-wrap break-words">{turn.content || (busy && index === turns.length-1 ? "Working…" : "")}</p>
          </div>)}
        </div>
        {error && <p role="alert" className="mx-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{error} <Link href="/account" className="underline">Account</Link></p>}
        {review && <a className="mobile-review" href="#basket">Review your order · ₹{cart?.total} ↓</a>}
        <form className="composer" onSubmit={e => {e.preventDefault(); void submit(draft);}}>
          <input aria-label="Message Genie" className="min-w-0 flex-1 p-2" placeholder="Message Genie…" value={draft}
            onChange={e => setDraft(e.target.value)} maxLength={1200} />
          <button aria-label="Send message" disabled={busy || !draft.trim()}><Icon name="arrow"/></button>
        </form>
        <Voice disabled={busy} reply={turns.at(-1)?.content ?? ""}
          onText={text => setDraft(current => (current + " " + text).trim())} />
      </section>
      <aside id="basket" className="basket">
        <h2><Icon name="bag"/>{review ? "Review your order" : "Your cart"}<span>{cart?.items.reduce((n,i)=>n+i.quantity,0) ?? 0}</span></h2>
        {cart?.restaurant ? <p className="mt-5 font-bold">{cart.restaurant}</p> :
          <div className="empty"><span><Icon name="bag"/></span><strong>Your cart is empty</strong>
            <p>Ask Genie for a recommendation or pick something from a menu.</p>
            <Link href="/order?view=menu">Browse menus <Icon name="arrow"/></Link></div>}
        {cart?.items.map(i => <div key={i.dish_id} className="my-4 flex justify-between gap-2 text-sm">
          <span>{i.quantity} × {i.name}</span><strong>₹{i.subtotal}</strong>
        </div>)}
        <div className="my-4 flex justify-between border-t border-green-900/10 pt-4 font-bold"><span>Total</span><span>₹{cart?.total ?? 0}</span></div>
        {cart && <div className="budget"><progress aria-label="Budget used" value={cart.total} max={cart.budget}/>
          <span>₹{Math.max(0,cart.budget-cart.total)} left of ₹{cart.budget}</span><Link href="/account">Edit budget</Link></div>}
        {cart?.blocked && <p role="alert">{cart.blocked}</p>}
        {review && <div className="space-y-3">
          <p className="text-sm">{review.second ? "Over ₹2,000. Confirm this total again?" : "Place this simulated order?"}</p>
          <button className="w-full cursor-pointer rounded-xl bg-green-950 p-3 font-bold text-white" disabled={busy} onClick={() => submit("yes")}>
            {review.second ? "Confirm again" : "Yes, place order"} · ₹{cart?.total}
          </button>
          <button className="w-full cursor-pointer underline" disabled={busy} onClick={() => submit("no")}>No, keep editing</button>
        </div>}
        {tracked.length > 0 && <Link className="my-3 block font-bold text-orange-800 underline" href="/order">View my orders →</Link>}
      </aside>
    </div>
  );
}
