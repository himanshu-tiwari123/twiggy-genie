import { useEffect, useState } from "react";
import { api, type Order } from "./api";
import { cancelBeforeSeconds, deliveryTiming, stages } from "@/services/lifecycle";
import { Icon } from "../brand";
import { DeliveryMap } from "./delivery-map";
import { FoodPhoto } from "./food-photo";

const labels = ["Order placed","Accepted","Preparing","Out for delivery","Delivered"];

export function Tracker({ initial }: { initial: Order }) {
  const [order, setOrder] = useState(initial);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const path = "orders/" + order.order_id;
  const done = ["DELIVERED", "CANCELLED"].includes(order.status);
  const [elapsed, setElapsed] = useState(initial.elapsed ?? 0);

  // Keep the countdown and map on one clock between server updates.
  useEffect(() => {
    if (done) return;
    const started = performance.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((performance.now() - started) / 1000);
      setElapsed(previous => Math.max(previous, (order.elapsed ?? 0) + seconds));
    }, 1000);
    return () => clearInterval(timer);
  }, [done, order.elapsed]);

  useEffect(() => {
    if (done || busy) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const latest = await api<Order>(path);
        if (active) {
          setOrder(latest);
          setElapsed(previous => Math.max(previous, latest.elapsed ?? 0));
          setMessage("");
        }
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


  const index = stages.findIndex(stage => stage === order.status);
  const {receipt} = order;
  const details = receipt.items.map(i=>i.quantity + " × " + i.name).join(", ");
  const { arrival, remaining, countdown } = deliveryTiming(order.placed_at, elapsed);
  const clock = { timeZone:"Asia/Kolkata", hour:"numeric", minute:"2-digit" } as const;
  const date = new Date(order.placed_at).toLocaleString("en-IN", {...clock,day:"numeric",month:"short"});
  const arrivalTime = arrival.toLocaleTimeString("en-IN", clock);
  return <article className={"ticket" + (done ? " settled" : "")}>
    <div className="ticket-content">
      <div className="ticket-heading">
        <FoodPhoto cuisine={order.cuisine} id={receipt.restaurant_id}/>
        <div><span className="ticket-label" role="status">{labels[index] ?? "Cancelled"}</span>
          <h2>{receipt.restaurant}</h2><small>{date} · ₹{receipt.total}</small></div>
      </div>
      {!done && <div className="arrival">
        <Icon name="clock"/>
        <div><small>Estimated arrival</small>
          <time dateTime={arrival.toISOString()}>{arrivalTime}</time></div>
        <strong role="timer">{remaining ? countdown + " left" : "Arriving now"}</strong>
      </div>}
      {order.status === "DELIVERED" && <div className="arrival delivered" role="status">
        <span aria-hidden="true">✓</span>
        <div><strong>Your order was delivered</strong>
          <time dateTime={arrival.toISOString()}>{arrival.toLocaleString("en-IN", {...clock,day:"numeric",month:"short"})}</time>
        </div>
      </div>}
      <p className="order-dishes">{details}</p>
      {!done && <ol className="journey">
        {labels.map((name,i)=><li key={name} className={i<=index ? "reached" : ""}
          aria-current={i===index ? "step" : undefined}>{name}</li>)}
      </ol>}
      {done && <button className="ticket-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? "Hide details −" : "View details +"}</button>}
      {expanded && <div className="receipt">
        {receipt.items.map(i=><p key={i.dish_id}>{i.quantity} × {i.name}<strong>₹{i.subtotal}</strong></p>)}
        <small>{receipt.address} · {receipt.city}</small>
      </div>}
      {order.can_cancel && elapsed < cancelBeforeSeconds && <button className="cancel" disabled={busy} onClick={cancel}>{busy ? "Cancelling…" : "Cancel order"}</button>}
      {message && <p role="status">{message}</p>}
    </div>
    {!done && typeof order.lat === "number" && typeof order.lng === "number" &&
      <DeliveryMap start={{lat:order.lat,lng:order.lng}} address={[receipt.address,receipt.city].filter(Boolean).join(", ")}
        elapsed={elapsed} status={order.status}/>}
  </article>;
}
