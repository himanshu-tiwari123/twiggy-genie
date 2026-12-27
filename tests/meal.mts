import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { connectDatabase } from "../src/db/client.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { chat, type ChatEvent } from "../src/agent/genie.ts";
import { dishList } from "../src/agent/meal.ts";
import { matchesDish } from "../src/services/catalog.ts";

const text = "give me samosa and veg biryani";
assert.deepEqual(dishList(text), ["samosa", "veg biryani"]);
assert.deepEqual(dishList("order dosa and idli under ₹300"), []);
assert(matchesDish("Veg Dum Biryani", "veg biryani"));
assert(!matchesDish("Nonveg Biryani", "veg biryani"));

const sql = connectDatabase().$client;
const token = await createEvalToken({ city:"Hyderabad", diet:"veg", allergens:["peanut"], budget:600 });
const hash = createHash("sha256").update(token).digest("hex");
try {
  const profile = await evalIdentity("Bearer " + token);
  assert(profile);
  const events: ChatEvent[] = [];
  await chat(profile, { text, history:[] }, e => events.push(e));
  const reply = events.filter(e => e.type === "text").map(e => e.text).join("");
  console.log(reply);
  assert.match(reply, /couldn’t find samosa.*Veg Dum Biryani.*₹\d+.*Should I add/);
  assert.deepEqual(events.filter(e => e.type === "tool").map(e => e.name),
    ["view_cart", "search_restaurants", "search_restaurants", "get_menu"]);
  assert(!events.some(e => e.type === "preview" || e.type === "placed"));
  console.log("Passed. Four read-only calls, no checkout.");
} finally {
  await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
  await sql.end();
}
