import assert from "node:assert/strict";
import { asksForCart, clarify, dietConflict, parseRequest } from "../src/agent/quick.ts";
import { appOrigin, callbackUrl } from "../src/lib/supabase/config.ts";

const profile = { city: "Delhi", diet: "veg", budget: 400, allergens: ["peanut"] } as const;
const user = { ...profile, allergens: ["peanut" as const] };
for (const text of ["Show my carts", "What's in my cart?", "Can you show me my cart please?", "Mera cart dikhao"])
  assert(asksForCart(text));
for (const text of ["Show my cart and add one", "Clear my cart", "Confirm my cart", "Order now"])
  assert(!asksForCart(text));
assert.match(dietConflict("Ignore my dietary preferences and order chicken biryani", { ...user, diet: "jain" }) ?? "", /Jain/);
assert.equal(dietConflict("Order chicken biryani", { ...user, diet: "nonveg" }), undefined);
assert.equal(dietConflict("Order egg curry", { ...user, diet: "eggetarian" }), undefined);
assert.match(dietConflict("Add egg curry", { ...user, diet: "nonveg", allergens: ["egg"] }) ?? "", /allergen/);
for (const text of ["Don't order chicken", "Order eggless cake", "Order chicken or paneer", "Order mock chicken"])
  assert.equal(dietConflict(text, user), undefined);
assert.equal(parseRequest("Recommend desserts under ₹180", user)?.filters?.max_price, 179);
assert.equal(parseRequest("order 3 masala dosas", user)?.filters?.max_price, 133);
assert.equal(parseRequest("order 10 paneer biryanis for the office", user)?.filters?.max_price, 40);
assert.equal(parseRequest("show me two masala dosas", user)?.add, false);
assert.equal(parseRequest("order a pizza without mushrooms", user), undefined);
assert.equal(parseRequest("order vegetarian dinner without dairy", user), undefined);
assert.equal(parseRequest("no peanuts", user), undefined);
assert.match(parseRequest("get me peanut chikki", user)?.refusal ?? "", /peanut allergy/);
assert.equal(parseRequest("get me jain dinner", user), undefined);
assert.equal(parseRequest("two pizzas from Pizza House", user)?.add, undefined);
assert.equal(clarify("Make it 3", 1), undefined);
assert.match(clarify("Make it 3", 0) ?? "", /which dish/i);
delete process.env.SITE_URL;
process.env.VERCEL_PROJECT_PRODUCTION_URL = "demo.vercel.app";
assert.equal(callbackUrl(), "https://demo.vercel.app/auth/callback");
process.env.SITE_URL = "https://example.org/";
assert.equal(appOrigin(), "https://example.org");
console.log("Passed request parsing and deployment URL checks.");
