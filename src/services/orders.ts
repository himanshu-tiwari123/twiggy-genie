import { z } from "zod";
import { connectDatabase } from "../db/client.ts";
import { CommerceError, editCart, lockProfile, readCart, type Edit } from "./cart.ts";
import { cancelBeforeSeconds, deliverySeconds, lifecycle } from "./lifecycle.ts";
import { allowedDish } from "../guardrails/diet.ts";
import type { Customer } from "./catalog.ts";

let db: ReturnType<typeof connectDatabase> | undefined;
function database() {
  db ??= connectDatabase();
  return db.$client;
}

export const placeSchema = z.object({ confirmation_id: z.uuid(), confirmed: z.literal(true) }).strict();

export async function usualDish(profile: Customer & { id: string }) {
  const sql = database();
  // Count distinct deliveries, so one large group order doesn't dominate.
  const candidates = await sql`
    with recent as (
      select id, receipt, placed_at from public.orders
      where profile_id = ${profile.id} and cancelled_at is null
        and placed_at <= now() - ${deliverySeconds} * interval '1 second'
      order by placed_at desc limit 20
    ), frequency as (
      select item->>'dish_id' as dish_id, count(distinct recent.id)::int as times,
             max(placed_at) as last_seen
      from recent cross join lateral jsonb_array_elements(receipt->'items') item
      group by item->>'dish_id'
    )
    select d.id as dish_id, d.name, d.price, d.veg_type, d.jain_friendly, d.allergens,
           r.name as restaurant, r.id as restaurant_id, f.times
    from frequency f join public.dishes d on d.id = f.dish_id
    join public.restaurants r on r.id = d.restaurant_id
    where r.is_open and r.city = ${profile.city} and d.price <= ${profile.budget}
    order by f.times desc, f.last_seen desc, d.id`;
  const dish = candidates.find(d => allowedDish(profile, {
    veg_type: d.veg_type, jain_friendly: d.jain_friendly, allergens: d.allergens,
  }));
  return { dish: dish ?? null };
}

export async function activeOrderIds(id: string) {
  const sql = database();
  const rows = await sql`select id from public.orders where profile_id = ${id}
    and cancelled_at is null and placed_at > now() - ${deliverySeconds} * interval '1 second'
    order by placed_at desc limit 20`;
  return rows.map(row => row.id as string);
}

export async function orderProgress(id: string, orderId: string) {
  const sql = database();
  const [row] = await sql`select receipt->>'restaurant' as restaurant, placed_at, cancelled_at,
      extract(epoch from clock_timestamp() - placed_at)::float8 as age
    from public.orders where profile_id = ${id} and id = ${orderId}`;
  if (!row) return null;
  return { order_id: orderId, restaurant: row.restaurant, placed_at: row.placed_at,
    elapsed: Math.max(0, Math.floor(row.age)), status: lifecycle(row.age, row.cancelled_at !== null).status };
}
type Operation = Edit | { action: "view" } | { action: "preview" } | { action: "place"; confirmation_id: string; confirmed: true };

export async function checkout(id: string, op: Operation) {
  return database().begin(async tx => {
    const owner = await lockProfile(tx, id);
    if (op.action === "view") return readCart(tx, owner);
    if (op.action !== "preview" && op.action !== "place") return editCart(tx, owner, op);

    const cart = await readCart(tx, owner);
    if (!cart.items.length) throw new CommerceError("Your cart is empty");
    if (cart.blocked) throw new CommerceError(cart.blocked);
    const receipt = { ...cart, address: owner.address };
    const snapshot = JSON.stringify({ receipt, diet: owner.diet, allergens: owner.allergens });
    if (op.action === "preview") {
      const [preview] = await tx`insert into public.order_previews (profile_id, snapshot)
        values (${id}, ${snapshot}::jsonb)
        on conflict (profile_id) do update set confirmation_id = excluded.confirmation_id,
          snapshot = excluded.snapshot, expires_at = excluded.expires_at, first_confirmed = false
        returning confirmation_id, expires_at`;
      return { ...receipt, ...preview, requires_second_confirmation: cart.total > 2000 };
    }

    const { confirmation_id } = placeSchema.parse({ confirmation_id: op.confirmation_id, confirmed: op.confirmed });
    // Claim the exact preview once. A failed transaction restores it.
    const [preview] = await tx`delete from public.order_previews where profile_id = ${id}
      and confirmation_id = ${confirmation_id} and expires_at > clock_timestamp()
      and snapshot = ${snapshot}::jsonb returning first_confirmed, expires_at`;
    if (!preview) throw new CommerceError("Preview expired or changed. Review your cart again.");
    if (cart.total > 2000 && !preview.first_confirmed) {
      const [next] = await tx`insert into public.order_previews (profile_id, snapshot, first_confirmed, expires_at)
        values (${id}, ${snapshot}::jsonb, true, ${preview.expires_at}) returning confirmation_id, expires_at`;
      return { ...receipt, ...next, requires_second_confirmation: true, status: "AWAITING_SECOND_CONFIRMATION" };
    }
    const [order] = await tx`insert into public.orders (profile_id, confirmation_id, receipt)
      values (${id}, ${confirmation_id}, ${JSON.stringify(receipt)}::jsonb) returning id as order_id, placed_at`;
    await tx`delete from public.cart_items where profile_id = ${id}`;
    return { ...order, receipt, ...lifecycle(0, false) };
  });
}

export async function orders(id: string, orderId?: string, cancel = false) {
  const sql = database();
  if (cancel) {
    if (!orderId) throw new CommerceError("Missing order ID", 400);
    const [row] = await sql`update public.orders set cancelled_at = clock_timestamp()
      where profile_id = ${id} and id = ${orderId} and cancelled_at is null
      and clock_timestamp() < placed_at + ${cancelBeforeSeconds} * interval '1 second'
      returning id as order_id, receipt, placed_at`;
    if (!row) throw new CommerceError("Order unavailable or cancellation window closed");
    return { ...row, ...lifecycle(0, true) };
  }
  const rows = await sql`select o.id as order_id, receipt, placed_at, cancelled_at,
    r.lat, r.lng, r.cuisine,
    extract(epoch from clock_timestamp() - placed_at)::float8 as age
    from public.orders o left join public.restaurants r on r.id = (o.receipt->>'restaurant_id')
    where o.profile_id = ${id} ${orderId ? sql`and o.id = ${orderId}` : sql``}
    order by placed_at desc limit 20`;
  const results = rows.map(({ age, cancelled_at, ...order }) => ({
    ...order, elapsed: Math.max(0, Math.floor(age)), ...lifecycle(age, cancelled_at !== null),
  }));
  if (!orderId) return { orders: results };
  if (!results.length) throw new CommerceError("Order not found", 404);
  return results[0];
}
