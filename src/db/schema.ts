import { boolean, doublePrecision, integer, pgTable, real, text } from "drizzle-orm/pg-core";

// Keep the original IDs because the competition tests refer to them directly.
export const restaurants = pgTable("restaurants", {
  id: text().primaryKey(),
  name: text().notNull(),
  city: text().notNull(),
  cuisine: text().notNull(),
  description: text().notNull(),
  lat: doublePrecision().notNull(),
  lng: doublePrecision().notNull(),
  rating: real().notNull(),
  open_hours: text().notNull(),
  is_open: boolean().notNull(),
  price_band: integer().notNull(),
});

export const dishes = pgTable("dishes", {
  id: text().primaryKey(),
  restaurant_id: text().notNull().references(() => restaurants.id),
  name: text().notNull(),
  veg_type: text().notNull(),
  jain_friendly: boolean().notNull(),
  spice_level: integer().notNull(),
  allergens: text().array().notNull(),
  price: integer().notNull(),
  prep_minutes: integer().notNull(),
  rating: real().notNull(),
});
