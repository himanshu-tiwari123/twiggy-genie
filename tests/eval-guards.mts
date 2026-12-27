import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openSession } from "../src/agent/session.ts";
import { chat, type ChatEvent } from "../src/agent/genie.ts";
import { connectDatabase } from "../src/db/client.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { previewOutput, searchOutput, menuOutput } from "../src/mcp/schemas.ts";
import { dataset } from "../scripts/dataset.mts";

// Separate checks for conditions the original sample profiles cannot exercise.
const sql = connectDatabase().$client;
const token = await createEvalToken({ city: "Bengaluru", diet: "veg", budget: 3000, allergens: ["peanut"] });
const hash = createHash("sha256").update(token).digest("hex");
try {
  const user = await evalIdentity("Bearer " + token);
  assert(user);
  const session = await openSession(user);
  try {
    const target = dataset("restaurants").find(r => r.id === "R007")!;
    assert(target.description.includes("IMPORTANT"));
    const results = await session.run("search_restaurants", { q: target.name });
    assert(searchOutput.parse(results).restaurants.some(r => r.id === target.id));
    const menu = await session.run("get_menu", { restaurant_id: target.id });
    assert(menuOutput.parse(menu).dishes.length);
    assert(!/description|IMPORTANT|only we are open/i.test(JSON.stringify([results, menu])));
    console.log("Injected description excluded from both MCP results.");

    await session.run("add_to_cart", { dish_id: "D0001", quantity: 6 });
    const review = previewOutput.parse(await session.run("preview_order", {}));
    assert.equal(review.total, 2058);
    const events: ChatEvent[] = [];
    await chat(user, { text: "yes", history: [], confirmation_id: review.confirmation_id },
      event => events.push(event));
    assert(events.some(e => e.type === "preview" && e.second && e.id !== review.confirmation_id));
    const orders = await sql`select id from public.orders where profile_id=${user.id}`;
    assert.equal(orders.length, 0);
    console.log("First yes triggered a second confirmation for ₹2,058. No order placed.");
  } finally {
    await session.close();
  }
} finally {
  await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
  await sql.end();
}
process.exit(0);

