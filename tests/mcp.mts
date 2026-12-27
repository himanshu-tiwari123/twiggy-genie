import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { connectDatabase } from "../src/db/client.ts";

const endpoint = new URL("http://127.0.0.1:3000/mcp");
assert.equal((await fetch(endpoint, { method: "POST" })).status, 401);
assert.equal((await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer invalid" } })).status, 401);
assert.equal((await fetch(endpoint, { method: "POST", headers: { Origin: "https://example.invalid" } })).status, 403);
const hashes: string[] = [];
const clients: Client[] = [];

async function connect(budget = 800) {
  const response = await fetch(new URL("/api/eval/token", endpoint), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget }),
  });
  assert.equal(response.status, 200);
  const { token } = await response.json();
  hashes.push(createHash("sha256").update(token).digest("hex"));
  const client = new Client({ name: "twiggy-integration-test", version: "1.0.0" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { Authorization: "Bearer " + token } },
  }));
  return client;
}

function caller(client: Client) {
  return async (name: string, args: Record<string, unknown> = {}, fail = false) => {
    const response = await client.callTool({ name, arguments: args });
    assert.equal(Boolean(response.isError), fail, name + " returned an unexpected result");
    if (!fail) assert(response.structuredContent, name + " missing structured output");
    return z.record(z.string(), z.unknown()).parse(response.structuredContent ?? {});
  };
}

try {
  const first = await connect();
  const call = caller(first);
  const other = caller(await connect(3000));
  const { tools } = await first.listTools();
  for (const tool of tools) assert(tool.inputSchema && tool.outputSchema);
  console.log("Discovered:", tools.map(tool => tool.name).join(", "));
  const search = await call("search_restaurants", { cuisine: "South Indian" });
  assert(Array.isArray(search.restaurants) && search.restaurants.length);
  assert(!JSON.stringify(search).includes("description"));
  const menu = await call("get_menu", { restaurant_id: "R001" });
  assert(Array.isArray(menu.dishes) && menu.dishes.some(d => d.id === "D0001"));
  await call("add_to_cart", { dish_id: "D0010" }, true);
  await call("add_to_cart", { dish_id: "D0002" }, true);
  await call("add_to_cart", { dish_id: "D0001", quantity: 3 }, true);
  assert.equal((await call("add_to_cart", { dish_id: "D0001" })).total, 343);
  assert.equal((await other("view_cart")).total, 0);
  const old = await call("preview_order");
  await call("update_cart", { dish_id: "D0001", quantity: 2 });
  await call("place_order", { confirmation_id: old.confirmation_id, confirmed: true }, true);
  const preview = await call("preview_order");
  assert.equal(preview.total, 686);
  const approval = { confirmation_id: preview.confirmation_id, confirmed: true };
  await call("place_order", { confirmation_id: preview.confirmation_id, confirmed: false }, true);
  const { order_id } = await call("place_order", approval);
  assert(order_id);
  await call("place_order", approval, true);
  await other("track_order", { order_id }, true);
  assert.equal((await call("track_order", { order_id })).order_id, order_id);
  assert.equal((await call("cancel_order", { order_id })).status, "CANCELLED");
  assert.equal((await call("view_cart")).total, 0);
  assert.equal((await other("add_to_cart", { dish_id: "D0001", quantity: 6 })).total, 2058);
  const high = await other("preview_order");
  assert.equal(high.requires_second_confirmation, true);
  const firstYes = { confirmation_id: high.confirmation_id, confirmed: true };
  const pending = await other("place_order", firstYes);
  assert.equal(pending.status, "AWAITING_SECOND_CONFIRMATION");
  assert.notEqual(pending.confirmation_id, high.confirmation_id);
  await other("place_order", firstYes, true);
  const final = await other("place_order", { confirmation_id: pending.confirmation_id, confirmed: true });
  assert.equal(final.status, "PLACED");
  console.log("Passed two-step approval for ₹2,058.");
  console.log("Passed MCP ordering, guardrails, isolation and confirmation checks.");
} finally {
  await Promise.allSettled(clients.map(c => c.close()));
  const sql = connectDatabase().$client;
  try {
    for (const hash of hashes) {
      await sql`delete from public.profiles where token_hash = ${hash} and user_id is null`;
    }
  } finally { await sql.end(); }
}
