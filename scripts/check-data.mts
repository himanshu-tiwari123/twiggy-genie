import assert from "node:assert/strict";
import { z } from "zod";
import restaurants from "../data/restaurants.json" with { type: "json" };
import dishes from "../data/dishes.json" with { type: "json" };
import intents from "../data/intents.json" with { type: "json" };

function checkIds(rows: { id: string | number }[], count: number) {
  assert.equal(rows.length, count);
  assert.equal(new Set(rows.map(row => row.id)).size, count, "Duplicate IDs");
}

checkIds(restaurants, 120);
checkIds(dishes, 3000);
checkIds(intents, 40);

const cities = new Set(restaurants.map(r => r.city));
assert.equal(cities.size, 6);
const menuSizes = new Map(restaurants.map(r => [r.id, 0]));
const dietFields = z.object({
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  allergens: z.array(z.string().min(1)),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  // The supplied README says 1–5, but 430 dishes have a zero.
  spice_level: z.number().int().min(0).max(5),
});

for (const dish of dishes) {
  dietFields.parse(dish);
  const size = menuSizes.get(dish.restaurant_id);
  assert(size !== undefined, "Unknown restaurant for " + dish.id);
  menuSizes.set(dish.restaurant_id, size + 1);
}
for (const [id, size] of menuSizes) assert.equal(size, 25, id);
for (const intent of intents) {
  assert(cities.has(intent.profile.city));
  assert(intent.text.trim() && Object.keys(intent.expect).length);
}

console.log({
  cities: cities.size,
  restaurants: restaurants.length,
  closed: restaurants.filter(r => !r.is_open).length,
  dishes: dishes.length,
  intents: intents.length,
  uniqueRequests: new Set(intents.map(i => i.text)).size,
});
