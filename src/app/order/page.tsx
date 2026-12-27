"use client";

import Link from "next/link";
import { Header, Icon } from "../brand";
import { useRouter, useSearchParams } from "next/navigation";
import { FoodPhoto } from "./food-photo";
import "./shop.css";
import { Suspense, useEffect, useState } from "react";
import { api, type Cart, type Dish, type Order, type Preview, type Restaurant } from "./api";
import { Tracker } from "./tracker";

const button = "cursor-pointer rounded-xl bg-green-950 px-4 py-3 font-bold text-white disabled:opacity-50";
const small = "cursor-pointer rounded-lg border border-green-900/20 px-3 py-1 hover:bg-orange-50";

export default function OrderPage() {
  return <Suspense fallback={<main className="shell">Loading your orders…</main>}><OrderDesk/></Suspense>;
}

function OrderDesk() {
  const router = useRouter();
  const browse = useSearchParams().get("view") === "menu";
  const [query,setQuery] = useState("");
  const [cuisine,setCuisine] = useState("");
  const [sort,setSort] = useState("rating");
  const [places, setPlaces] = useState<Restaurant[]>();
  const [menu, setMenu] = useState<Restaurant & { dishes: Dish[] }>();
  const [cart, setCart] = useState<Cart>();
  const [preview, setPreview] = useState<Preview>();
  const [orders, setOrders] = useState<Order[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    function failed(err: Error) { if (active) setError(err.message); }
    if (browse) {
      api<Cart>("cart").then(data => { if (active) setCart(data); }).catch(failed);
      api<{ restaurants: Restaurant[] }>("restaurants").then(data => {
        if (active) setPlaces(data.restaurants);
      }).catch(failed);
    } else {
      api<{ orders: Order[] }>("orders").then(data => {
        if (active) setOrders(data.orders);
      }).catch(failed);
    }
    return () => { active = false; };
  }, [browse]);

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
        setOrders(undefined);
        router.push("/order");
        setCart({ ...preview, items: [], restaurant: null, total: 0 });
      } else setPreview(result);
    });
  }

  const second = preview?.status === "AWAITING_SECOND_CONFIRMATION";
  const basket = preview ?? cart;
  const visible = (places ?? []).filter(r => (!cuisine || r.cuisine === cuisine) &&
    (r.name+" "+r.cuisine).toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a,b)=>sort==="time" ? a.fastest_eta-b.fastest_eta : sort==="price" ? a.from_price-b.from_price : b.rating-a.rating);
  const alert = error && <p role="alert" className="shop-alert">{error} <Link href="/account">Check preferences</Link></p>;
  const credits = <a href="/food/credits.txt" className="photo-credit">Cuisine photos · Credits</a>;
  if (!browse) return <main className="shell shop">
    <Header page="order"/>
    <div className="shop-title"><h1>My orders</h1>
      <Link href="/order?view=menu">Browse restaurants <Icon name="arrow"/></Link></div>
    {alert}
    {!orders && !error && <p role="status">Finding your orders…</p>}
    {orders?.length === 0 && <div className="no-orders feast">
      <h2>Your first order<br/><em>starts here.</em></h2>
      <Link href="/chat">Ask Genie <Icon name="arrow"/></Link></div>}
    <div className="tickets">
      {orders?.map(order=><Tracker key={order.order_id} initial={order}/>)}
    </div>{credits}
  </main>;

  return <main className="shell shop">
    <Header page="menu"/>
    {alert}
    <div className="shop-title">
      <h1>{menu?.name ?? (cart ? "Restaurants in " + cart.city : "Restaurants")}</h1>
      <a href="#checkout"><Icon name="bag"/>Cart · ₹{basket?.total ?? 0}</a>
    </div>
    {!menu && <div className="catalog-tools">
      <input type="search" aria-label="Search restaurants and cuisines" value={query}
        placeholder="Search restaurants or cuisines" onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Sort restaurants" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="rating">Top rated</option><option value="time">Fastest delivery</option>
        <option value="price">Lowest price</option>
      </select>
      <div>{["",...new Set(places?.map(p=>p.cuisine))].map(c=>
        <button key={c} aria-pressed={cuisine===c} onClick={()=>setCuisine(c)}>{c || "All cuisines"}</button>)}</div>
    </div>}
    <div className="shop-grid">
      <section>
        {menu && <div className="menu-heading"><button onClick={()=>setMenu(undefined)}>← Restaurants</button>
          <span>{menu.cuisine} · ★ {menu.rating}</span></div>}
        {!menu && !visible.length && !error && <p role="status">{places?.length ? "No matches. Try a different cuisine." : places ? "No open restaurants match your preferences." : "Finding restaurants…"}</p>}
        <div className="food-grid">
          {!menu && visible.map(r=><button className="food-card" key={r.id} disabled={busy}
            onClick={()=>run(async()=>{
              const data = await api<{dishes:Dish[]}>("restaurants/"+r.id+"/menu");
              setMenu({...r,dishes:data.dishes});
              window.scrollTo({top:0});
            })}>
            <div className="cover"><FoodPhoto cuisine={r.cuisine} id={r.id}/>
              <span><Icon name="clock"/> {r.fastest_eta} min</span></div>
            <div className="food-name"><strong>{r.name}</strong><b>★ {r.rating}</b></div>
            <p>{r.cuisine} · From ₹{r.from_price}</p>
          </button>)}
          {menu?.dishes.map(d=><article key={d.id} className="food-card dish">
            <div className="cover"><FoodPhoto cuisine={menu.cuisine} dish={d.name} id={menu.id}/>
              <span>{d.eta_minutes} min</span></div>
            <div className="food-name"><strong>{d.name}</strong></div>
            <div className="dish-action">₹{d.price}<button disabled={busy} onClick={()=>edit("add",d.id)}>+ Add</button></div>
          </article>)}
        </div>
        {credits}
      </section>
      <aside id="checkout">
          <section className="rounded-3xl border border-green-900/10 bg-white p-6">
            <h2 className="text-xl font-bold">{preview ? "Review your order" : "Your cart"}</h2>
            <p className="mt-1 text-sm">{basket?.restaurant ?? "Select a dish to start your order."}</p>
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

            {busy && <p role="status">Updating…</p>}
          </section>
      </aside>
    </div>
  </main>;
}
