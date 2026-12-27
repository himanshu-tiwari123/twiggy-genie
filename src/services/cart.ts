import type { TransactionSql } from "postgres";
import { z } from "zod";
import { allowedDish } from "../guardrails/diet.ts";
import { evalSchema } from "../lib/profile.ts";

export class CommerceError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

const item = z.object({
  dish_id: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99),
});
export const editSchema = z.discriminatedUnion("action", [
  item.extend({ action: z.literal("add"), quantity: item.shape.quantity.default(1) }).strict(),
  item.extend({ action: z.literal("set") }).strict(),
  item.pick({ dish_id: true }).extend({ action: z.literal("remove") }).strict(),
  z.object({ action: z.literal("clear") }).strict(),
]);
export type Edit = z.infer<typeof editSchema>;

export async function lockProfile(tx: TransactionSql, id: string) {
  // Serialize checkout and edits for this customer only.
  const [row] = await tx`select id, diet, allergens, budget, city, address from public.profiles
    where id = ${id} and (expires_at is null or expires_at > clock_timestamp()) for update`;
  if (!row) throw new CommerceError("Session expired", 401);
  return evalSchema.extend({ id: z.uuid(), address: z.string() }).parse(row);
}
type Owner = Awaited<ReturnType<typeof lockProfile>>;

type Line = {
  dish_id: string; name: string; quantity: number; price: number; restaurant_id: string;
  restaurant: string; city: string; is_open: boolean; allergens: string[];
  veg_type: string; jain_friendly: boolean;
};

export async function readCart(tx: TransactionSql, owner: Owner) {
  const rows = await tx<Line[]>`
    select c.dish_id, c.quantity, d.name, d.price, d.restaurant_id, d.allergens,
           d.veg_type, d.jain_friendly, r.name as restaurant, r.city, r.is_open
    from public.cart_items c join public.dishes d on c.dish_id = d.id
    join public.restaurants r on d.restaurant_id = r.id
    where c.profile_id = ${owner.id} order by c.dish_id for share of d, r`;
  const total = rows.reduce((sum, row) => sum + row.price * row.quantity, 0);
  let blocked: string | null = null;
  if (rows.some(r => !r.is_open)) blocked = "Restaurant closed";
  else if (rows.some(r => r.city !== owner.city)) blocked = "Outside your delivery city";
  else if (rows.some(r => r.restaurant_id !== rows[0].restaurant_id)) blocked = "Choose one restaurant per order";
  else if (rows.some(r => !allowedDish(owner, r))) blocked = "Dish conflicts with your diet or allergens";
  else if (total > owner.budget) blocked = "Cart exceeds your ₹" + owner.budget + " budget";
  const items = rows.map(({ dish_id, name, price, quantity, allergens }) =>
    ({ dish_id, name, price, quantity, allergens, subtotal: price * quantity }));
  return {
    items, total, blocked, budget: owner.budget, city: owner.city,
    restaurant: rows[0]?.restaurant ?? null, restaurant_id: rows[0]?.restaurant_id ?? null,
  };
}

export async function editCart(tx: TransactionSql, owner: Owner, change: Edit) {
  const id = owner.id;
  if (change.action === "clear") {
    await tx`delete from public.cart_items where profile_id = ${id}`;
  } else if (change.action === "remove") {
    await tx`delete from public.cart_items where profile_id = ${id} and dish_id = ${change.dish_id}`;
  } else {
    const [dish] = await tx`select d.id, c.quantity from public.dishes d left join public.cart_items c
      on c.dish_id = d.id and c.profile_id = ${id} where d.id = ${change.dish_id}`;
    if (!dish) throw new CommerceError("Unknown dish", 404);
    if (change.action === "set" && !dish.quantity) throw new CommerceError("Dish is not in your cart", 404);
    const quantity = change.quantity + (change.action === "add" ? dish.quantity ?? 0 : 0);
    if (quantity > 99) throw new CommerceError("Maximum quantity is 99");
    await tx`insert into public.cart_items (profile_id, dish_id, quantity)
      values (${id}, ${change.dish_id}, ${quantity})
      on conflict (profile_id, dish_id) do update set quantity = excluded.quantity`;
  }
  // Nothing is committed if a validation error is thrown.
  const cart = await readCart(tx, owner);
  if (cart.blocked && (change.action === "add" || change.action === "set")) throw new CommerceError(cart.blocked);
  await tx`delete from public.order_previews where profile_id = ${id}`;
  return cart;
}
