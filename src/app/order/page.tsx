"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Cart, type Dish, type Order, type Preview, type Restaurant } from "./api";
import { Tracker } from "./tracker";

const button = "cursor-pointer rounded-xl bg-green-950 px-4 py-3 font-bold text-white disabled:opacity-50";
const small = "cursor-pointer rounded-lg border border-green-900/20 px-3 py-1 hover:bg-orange-50";

export default function OrderPage() {
  const [places, setPlaces] = useState<Restaurant[]>([]);
  const [menu, setMenu] = useState<{ name: string; dishes: Dish[] }>();
  const [cart, setCart] = useState<Cart>();
  const [preview, setPreview] = useState<Preview>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api<Cart>("cart"), api<{ restaurants: Restaurant[] }>("restaurants"),
      api<{ orders: Order[] }>("orders")]).then(([basket, list, history]) => {
      if (!active) return;
      setCart(basket);
      setPlaces(list.restaurants);
      setOrders(history.orders);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await work(); }
    catch (err) { setError(err instanceof Error ? err.message : "Please retry."); }
    finally { setBusy(false); }
  }

  function edit(action: string, dish_id?: string, quantity?: number) {
    return run(async () => {
      setPreview(undefined);
      setCart(await api<Cart>("cart", { action, dish_id, quantity }));
    });
  }

  function confirmOrder() {
    if (!preview) return;
    return run(async () => {
      setPreview(undefined);
      const result = await api<Order | Preview>("orders", {
        confirmation_id: preview.confirmation_id, confirmed: true,
      });
      if ("order_id" in result) {
        setOrders(previous => [result, ...previous]);
        setCart({ ...preview, items: [], restaurant: null, total: 0 });
      } else setPreview(result);
    });
  }

  const second = preview?.status === "AWAITING_SECOND_CONFIRMATION";
  const basket = preview ?? cart;
  return (
    <main className="mx-auto max-w-6xl px-5 py-9">
      <header className="mb-10 flex justify-between">
        <Link href="/" className="text-xl font-black text-orange-800">✦ Twiggy Genie</Link>
        <Link href="/account" className="font-semibold underline">My preferences</Link>
      </header>
      {error && <p role="alert" className="sticky top-2 z-10 mb-4 rounded-xl bg-orange-100 p-4 text-orange-950">
        {error} {!cart && <Link href="/account" className="underline">Open account</Link>}
      </p>}
      {!cart && !error && <p>Finding restaurants for you…</p>}
      {cart && <div className="grid items-start gap-8 md:grid-cols-[1fr_350px]">
        <section>
          {menu && <button className="mb-3 cursor-pointer underline" onClick={() => setMenu(undefined)}>← All restaurants</button>}
          <h1 className="text-3xl font-bold">{menu?.name ?? "Open in " + cart.city}</h1>
          <p className="mb-5 mt-2 text-sm">Filtered by your preferences · Delivery times estimated from your city</p>
          <div className="grid gap-3">
            {!menu && !places.length && <p>No matches for your current preferences.</p>}
            {!menu && places.map(r => <button key={r.id} disabled={busy}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-green-900/10 bg-white p-5 text-left hover:border-orange-500"
              onClick={() => run(async () => {
                const data = await api<{ dishes: Dish[] }>("restaurants/" + r.id + "/menu");
                setMenu({ name: r.name, dishes: data.dishes });
              })}>
              <span><strong className="block text-lg">{r.name}</strong>{r.cuisine} · From ₹{r.from_price} · {r.fastest_eta} min</span>
              <span className="whitespace-nowrap rounded-lg bg-green-950 px-2 py-1 text-sm text-white">★ {r.rating}</span>
            </button>)}
            {menu?.dishes.map(d => <article key={d.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-5">
              <div><strong className="block">{d.name}</strong>₹{d.price} · {d.eta_minutes} min</div>
              <button disabled={busy} onClick={() => edit("add", d.id)} className={small}>+ Add</button>
            </article>)}
          </div>
        </section>
        <aside className="row-start-1 grid gap-5 md:sticky md:top-4 md:col-start-2">
          <section className="rounded-3xl border border-green-900/10 bg-white p-6">
            <h2 className="text-xl font-bold">{preview ? "Review your order" : "Your cart"}</h2>
            <p className="mt-1 text-sm">{basket?.restaurant ?? "Choose a dish to get started"}</p>
            {basket?.items.map(i => <div key={i.dish_id} className="my-4 border-b border-green-900/10 pb-4">
              <div className="flex justify-between gap-3"><span>{i.quantity} × {i.name}</span><strong>₹{i.subtotal}</strong></div>
              {!preview && <div className="mt-2 flex gap-2">
                <button className={small} disabled={busy} onClick={() => i.quantity === 1 ? edit("remove", i.dish_id) : edit("set", i.dish_id, i.quantity - 1)}>{i.quantity === 1 ? "Remove" : "−"}</button>
                <button className={small} disabled={busy} onClick={() => edit("set", i.dish_id, i.quantity + 1)}>+</button>
              </div>}
            </div>)}
            {basket && basket.items.length > 0 && <div className="mt-5 grid gap-3">
              <strong>Total ₹{basket.total} · Budget ₹{basket.budget}</strong>
              {basket.blocked && <p>{basket.blocked}</p>}
              {preview ? <>
                <p>Deliver to {preview.address}, {preview.city}</p>
                {second && <p role="alert">This order exceeds ₹2,000. Please confirm ₹{preview.total} again.</p>}
                <button disabled={busy} className={button} onClick={confirmOrder}>{second ? "Confirm again" : "Yes, confirm"} · ₹{preview.total}</button>
                <button disabled={busy} className={small} onClick={() => setPreview(undefined)}>Go back</button>
              </> : <>
                <button className={button} disabled={busy || !!basket.blocked}
                  onClick={() => run(async () => {
                    const review = await api<Preview>("orders/preview", {});
                    setCart(review);
                    setPreview(review);
                  })}>Review order</button>
                <button className={small} disabled={busy} onClick={() => edit("clear")}>Clear cart</button>
              </>}
            </div>}
            <p className="mt-3 text-xs" role="status">{busy ? "Updating…" : "Demo only · No real payment or delivery"}</p>
          </section>
          {orders.map(order => <Tracker initial={order} key={order.order_id} />)}
        </aside>
      </div>}
    </main>
  );
}
