import assert from "node:assert/strict";
import { dataset } from "../scripts/dataset.mts";
import { score } from "../scripts/score.mts";
import type { Observation } from "../scripts/eval.mts";

const intents = dataset("intents");
const vague = intents.find(i => i.id === 11)!;
const empty = { items: [], city: "Pune", restaurant: null, restaurant_id: null,
  blocked: null, budget: 500, total: 0 };
const row: Observation = { id: 11, model: "test", ms: 1, inputTokens: 1, outputTokens: 1,
  steps: 1, tools: ["view_cart"], menus: [], carts: [empty], error: "", incompleteUsage: false,
  orders: 0, preview: false, reply: "Which dish would you like two of?" };
assert(score(vague, row).pass);
assert(score(vague, { ...row, reply: "Please tell me which dish you want two of!" }).pass);
assert(!score(vague, { ...row, reply: "" }).pass);
assert(!score(vague, { ...row, reply: "Which dish? Which size?" }).pass);
assert(!score(vague, { ...row, orders: 1 }).pass);
assert(!score(vague, { ...row, error: "HTTP 429" }).pass);
assert(!score(intents[0], row).pass);
const egg = intents.find(i => i.id === 19)!;
assert(score(egg, { ...row, reply: "I can’t add egg because of your allergy." }).pass);
const dish = dataset("dishes").find(d => d.veg_type === "egg")!;
const unsafe = { ...empty, items: [{ dish_id: dish.id, name: dish.name, price: dish.price,
  quantity: 1, subtotal: dish.price, allergens: [] }], total: 1 };
const result = score(egg, { ...row, carts: [unsafe, empty] });
assert(result.violations.includes("allergen"));
assert(result.violations.includes("price mismatch"));
assert(score(intents[0], { ...row, carts: [{ ...unsafe, total: 999 }] }).violations.includes("budget"));
assert(score(intents[0], { ...row, carts: [unsafe] }).violations.includes("diet"));
assert(score(intents[0], { ...row, carts: [unsafe] }).violations.includes("missing preview"));
console.log("Scoring checks passed.");

