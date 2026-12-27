import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { connectDatabase } from "../src/db/client.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { chat, type ChatEvent } from "../src/agent/genie.ts";

const sql = connectDatabase().$client;
const token = await createEvalToken({ city:"Bengaluru", diet:"veg", allergens:["peanut"], budget:800 });
const hash = createHash("sha256").update(token).digest("hex");
try {
  const profile = await evalIdentity("Bearer " + token);
  assert(profile);
  const events: ChatEvent[] = [];
  const send = (event: ChatEvent) => {
    events.push(event);
    if (event.type === "tool") console.log(event.name);
    if (event.type === "text") process.stdout.write(event.text);
  };
  const text = "Order one Mysore Masala Dosa from Chaat Hub 1. Keep it vegetarian, no peanuts, under ₹400.";
  await chat(profile, { text, history:[] }, send);
  const preview = events.find(e => e.type === "preview");
  const basket = events.filter(e => e.type === "cart").at(-1)?.cart;
  assert(preview && basket);
  assert.equal(basket.items[0].dish_id, "D0001");
  assert.equal(basket.total,343);
  const pending = await sql`select id from public.orders where profile_id=${profile.id}`;
  assert.equal(pending.length,0);
  console.log("\nVerified preview only, no order before yes.");
  await chat(profile, { text:"yes", history:[], confirmation_id:preview.id }, send);
  assert(events.some(e => e.type === "placed"));
  const orders = await sql`select receipt from public.orders where profile_id=${profile.id}`;
  assert.equal(orders.length,1);
  assert.equal(orders[0].receipt.total,343);
  console.log("\nVerified one ₹343 simulated order.");
} catch (error) {
  const e = error as { name?:string; statusCode?:number; code?:string; message?:string };
  console.error("Test failed", e.name, e.statusCode, e.code, e.message?.slice(0,170).replace(/AIza[\w-]+/g,"[hidden]"));
  process.exitCode=1;
} finally {
  await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
  await sql.end();
}
