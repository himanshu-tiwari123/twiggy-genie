import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { connectDatabase } from "../db/client.ts";
import { restaurants, dishes } from "../db/schema.ts";
import { matchingMenus, type Customer, type filters } from "./catalog.ts";

let db: ReturnType<typeof connectDatabase> | undefined;

export async function getRestaurants(profile: Customer, query: z.infer<typeof filters>, id?: string) {
  db ??= connectDatabase();
  const { name, city, cuisine, lat, lng, rating, is_open } = restaurants;
  const places = await db.select({ id: restaurants.id, name, city, cuisine, lat, lng, rating, is_open })
    .from(restaurants).where(eq(city, profile.city));
  if (!places.length) return null;
  const place = places.find(p => p.id === id);
  if (id && !place) return null;
  if (place && !place.is_open) return { closed: true } as const;
  const center = {
    lat: places.reduce((sum, p) => sum + p.lat, 0) / places.length,
    lng: places.reduce((sum, p) => sum + p.lng, 0) / places.length,
  };

  const rows = await db.select({
    restaurant: { id: restaurants.id, name, city, cuisine, lat, lng, rating, is_open },
    dish: dishes,
  }).from(dishes).innerJoin(restaurants, eq(restaurants.id, dishes.restaurant_id))
    .where(and(eq(city, profile.city), eq(is_open, true), id ? eq(restaurants.id, id) : undefined))
    .orderBy(dishes.id);
  return matchingMenus(rows, profile, query, center);
}
