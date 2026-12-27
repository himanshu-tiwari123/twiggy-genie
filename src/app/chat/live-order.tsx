import Link from "next/link";
import { useEffect, useState } from "react";
import { deliveryTiming, stages } from "@/services/lifecycle";
import { Icon } from "../brand";

type Progress = {
  order_id: string; restaurant: string; placed_at: string; elapsed: number;
  status: typeof stages[number] | "CANCELLED";
};

const messages = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted your order",
  PREPARING: "Your food is being prepared",
  OUT_FOR_DELIVERY: "Your order is on the way",
  DELIVERED: "Your order was delivered",
  CANCELLED: "Order cancelled",
};

export function LiveOrder({ id, finished }: { id: string; finished: () => void }) {
  const [update, setUpdate] = useState<Progress>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const events = new EventSource("/api/orders/" + id + "/events");
    events.onmessage = event => {
      const data: Progress = JSON.parse(event.data);
      if (data.order_id !== id) return;
      setUpdate(data);
      setNotice("");
      if (data.status === "DELIVERED" || data.status === "CANCELLED") {
        events.close();
        finished();
      }
    };
    events.onerror = () => setNotice(events.readyState === EventSource.CLOSED
      ? "Live updates stopped. Check My orders." : "Reconnecting…");
    return () => events.close();
  }, [id, finished]);

  const arrival = update && deliveryTiming(update.placed_at, update.elapsed).arrival
    .toLocaleTimeString("en-IN", { timeZone:"Asia/Kolkata", hour:"numeric", minute:"2-digit" });
  return <Link className="live-order" href="/order">
    <Icon name="bag"/>
    <div role="status">
      <strong>{update ? messages[update.status] : "Tracking your order…"}</strong>
      {update && <small>{update.restaurant}
        {update.status !== "CANCELLED" && (update.status === "DELIVERED" ? " · Delivered at " : " · ETA ") + arrival}
      </small>}
      {notice && <small>{notice}</small>}
    </div>
    <Icon name="arrow"/>
  </Link>;
}
