import { z } from "zod";
import type { Profile } from "../lib/profile.ts";
import type { dishes } from "../db/schema.ts";
import { allowedDish } from "../guardrails/diet.ts";

export const filters = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(60).optional(),
  veg: z.enum(["true", "false"]).optional(),
  max_price: z.coerce.number().positive().optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  max_eta: z.coerce.number().positive().optional(),
  min_spice: z.coerce.number().int().min(0).max(5).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
}).strict().refine(f => (f.lat === undefined) === (f.lng === undefined), "Provide both lat and lng");

type Position = { lat: number; lng: number };
type Restaurant = Position & {
  id: string; name: string; rating: number; city: string; cuisine: string; is_open: boolean;
};
export type Customer = Omit<Profile, "address">;
type Dish = typeof dishes.$inferSelect;

// Allow intervening words, e.g. "veg biryani" matches "Veg Dum Biryani".
export function matchesDish(name: string, query: string) {
  const words = name.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
  const terms = query.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
  let next = 0;
  for (const word of words) {
    if (word === terms[next]) next++;
  }
  return terms.length > 0 && next === terms.length;
}

// Approximate travel at 20 km/h using the great-circle distance.
export function travelMinutes(a: Position, b: Position) {
  const rad = Math.PI / 180;
  const h = Math.sin((a.lat - b.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lng - b.lng) * rad / 2) ** 2;
  return Math.ceil(2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h))) * 3);
}

export function matchingMenus(rows: { restaurant: Restaurant; dish: Dish }[],
  profile: Customer, filter: z.infer<typeof filters>, cityCenter: Position) {
  const destination = filter.lat !== undefined && filter.lng !== undefined
    ? { lat: filter.lat, lng: filter.lng } : cityCenter;
  const maxPrice = Math.min(profile.budget, filter.max_price ?? Infinity);
  const menus = new Map<string, {
    id: string; name: string; city: string; cuisine: string; rating: number;
    dishes: (Dish & { eta_minutes: number })[];
  }>();
  for (const { restaurant: r, dish } of rows) {
    if (!r.is_open || r.city !== profile.city || r.rating < (filter.min_rating ?? 0)) continue;
    if (filter.cuisine && !r.cuisine.toLowerCase().includes(filter.cuisine.toLowerCase())) continue;
    if (filter.q && !matchesDish(dish.name, filter.q) &&
      ![r.name, r.cuisine].some(s => s.toLowerCase().includes(filter.q!.toLowerCase()))) continue;
    if (!allowedDish(profile, dish) || dish.price > maxPrice) continue;
    if (filter.veg === "true" && dish.veg_type !== "veg") continue;
    if (dish.spice_level < (filter.min_spice ?? 0)) continue;
    const eta = dish.prep_minutes + travelMinutes(r, destination);
    if (filter.max_eta && eta > filter.max_eta) continue;
    // Only return approved restaurant fields. Descriptions contain untrusted text.
    const menu = menus.get(r.id) ?? {
      id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating, dishes: [],
    };
    menu.dishes.push({ ...dish, eta_minutes: eta });
    menus.set(r.id, menu);
  }
  return {
    eta_basis: destination === cityCenter ? "city_estimate" : "delivery_coordinates",
    restaurants: Array.from(menus.values()).sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id)),
  };
}
