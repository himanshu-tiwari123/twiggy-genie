import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { connectDatabase } from "../src/db/client.ts";
import { lifecycle, stages } from "../src/services/lifecycle.ts";

const sql = connectDatabase().$client;
const hashes: string[] = [];
const port = Number(process.env.TEST_PORT || 3000);
const api = "http://127.0.0.1:" + port + "/api";
async function customer(budget: number, city = "Bengaluru") {
  const response = await fetch(api + "/eval/token", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city, budget }),
  });
  assert.equal(response.status, 200);
  const { token } = await response.json();
  hashes.push(createHash("sha256").update(token).digest("hex"));
  return async (path: string, body?: object, status = 200, method = body ? "POST" : "GET") => {
    const res = await fetch(api + path, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    assert.equal(res.status, status, path + " returned " + res.status + " expected " + status);
    return res.json();
  };
}

const add = (dish_id: string, quantity = 1) => ({action:"add", dish_id, quantity});
const yes = (confirmation_id: string) => ({ confirmation_id, confirmed:true });
try {
  stages.forEach((stage, index) => assert.equal(lifecycle(30 * index, false).status, stage));
  assert.equal(lifecycle(500, true).status, "CANCELLED");
  const a = await customer(800);
  console.log("Testing cart restrictions");
  const b = await customer(5000);
  await a("/orders/preview", {}, 409);
  await a("/cart", add("D0001", 0), 400);
  await a("/cart", add("D0002"), 409);
  await a("/cart", add("D0010"), 409);
  await a("/cart", add("D0001", 3), 409);
  assert.equal((await a("/cart")).total, 0);
  assert.equal((await a("/cart", add("D0001"))).total, 343);
  await a("/cart", add("D0606"), 409);
  assert.equal((await b("/cart")).total, 0);
  const old = await a("/orders/preview", {});
  await a("/cart", { action:"set", dish_id:"D0001", quantity:2 });
  await a("/orders", yes(old.confirmation_id), 409);
  const preview = await a("/orders/preview", {});
  assert.equal(preview.total, 686);
  await a("/orders", {confirmation_id:preview.confirmation_id}, 400);
  await b("/cart", add("D0001", 2));
  await b("/orders", yes(preview.confirmation_id), 409);
  await sql`update public.order_previews set expires_at=now()-interval '1 minute'
    where confirmation_id=${preview.confirmation_id}`;
  await a("/orders", yes(preview.confirmation_id), 409);
  const current = await a("/orders/preview", {});
  console.log("Testing checkout and cancellation");
  const order = await a("/orders", yes(current.confirmation_id));
  assert.equal(order.status, "PLACED");
  await a("/orders", yes(current.confirmation_id), 409);
  assert.equal((await a("/cart")).total, 0);
  const path = "/orders/" + order.order_id;
  const tracking = await a(path);
  const [pickup] = await sql`select lat,lng from public.restaurants where id=${tracking.receipt.restaurant_id}`;
  assert.equal(tracking.lat, pickup.lat);
  assert.equal(tracking.lng, pickup.lng);
  assert(tracking.elapsed >= 0);
  await b(path, undefined, 404);
  await b(path, undefined, 409, "DELETE");
  assert.equal((await a(path, undefined, 200, "DELETE")).status, "CANCELLED");
  assert.equal((await a(path)).status, "CANCELLED");
  await b("/cart", { action:"remove", dish_id:"D0001" });
  await b("/cart", add("D0001", 6));
  const high = await b("/orders/preview", {});
  console.log("Testing second confirmation");
  const second = await b("/orders", yes(high.confirmation_id));
  assert.equal(second.status, "AWAITING_SECOND_CONFIRMATION");
  assert.equal((await b("/orders")).orders.length, 0);
  await b("/orders", yes(high.confirmation_id), 409);
  const placed = await b("/orders", yes(second.confirmation_id));
  assert.equal(placed.receipt.total, 2058);
  for (const [i, stage] of stages.entries()) {
    console.log("Checking", stage);
    await sql`update public.orders set placed_at=now()-${i * 30} * interval '1 second'
      where id=${placed.order_id}`;
    assert.equal((await b("/orders/" + placed.order_id)).status, stage);
  }
  await b("/orders/" + placed.order_id, undefined, 409, "DELETE");
  const delhi = await customer(5000, "Delhi");
  await delhi("/cart", add("D0951"), 409);
  console.log("Passed cart, guardrails, checkout, isolation, cancellation and all five stages.");
} finally {
  for (const hash of hashes) {
    await sql`delete from public.profiles where user_id is null and token_hash=${hash}`;
  }
  await sql.end();
}
