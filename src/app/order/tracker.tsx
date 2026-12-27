import { useEffect, useState } from "react";
import { api, type Order } from "./api";
import { stages } from "@/services/lifecycle";

export function Tracker({ initial }: { initial: Order }) {
  const [order, setOrder] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const path = "orders/" + order.order_id;
  const done = ["DELIVERED", "CANCELLED"].includes(order.status);

  useEffect(() => {
    if (done || busy) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const latest = await api<Order>(path);
        if (active) { setOrder(latest); setMessage(""); }
      } catch {
        if (active) setMessage("Reconnecting…");
      }
      if (active) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    return () => { active = false; clearTimeout(timer); };
  }, [path, done, busy]);

  async function cancel() {
    setBusy(true);
    try {
      setOrder(await api<Order>(path, undefined, "DELETE"));
      setMessage("");
    } catch { setMessage("Cancellation failed. Checking status…"); }
    finally { setBusy(false); }
  }

  return (
    <section className="rounded-3xl bg-green-950 p-6 text-white" aria-live="polite">
      <p className="text-sm text-green-200">Simulated delivery · ₹{order.receipt.total}</p>
      <h2 className="mt-1 text-xl font-bold">{order.receipt.restaurant}</h2>
      <p className="my-3 text-sm">{order.receipt.items.map(i => i.quantity + " × " + i.name).join(", ")}</p>
      {order.status === "CANCELLED" ? <strong>Cancelled</strong> : (
        <ol className="space-y-2 text-sm">
          {stages.map((stage, i) => {
            const reached = i <= stages.findIndex(s => s === order.status);
            return <li key={stage} className={reached ? "text-white" : "text-green-200/65"}>
              {reached ? "●" : "○"} {stage.replaceAll("_", " ").toLowerCase()}
            </li>;
          })}
        </ol>
      )}
      {order.can_cancel && <button disabled={busy} onClick={cancel} className="mt-5 cursor-pointer underline">Cancel order</button>}
      {message && <p>{message}</p>}
    </section>
  );
}
