import assert from "node:assert/strict";
import { z } from "zod";
import { createHash } from "node:crypto";
import { connectDatabase } from "../src/db/client.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { chat, type ChatEvent } from "../src/agent/genie.ts";
import { openSession } from "../src/agent/session.ts";
import { cartOutput, menuOutput, previewOutput } from "../src/mcp/schemas.ts";

const sql = connectDatabase().$client;
const hashes: string[] = [];
const sessions: Awaited<ReturnType<typeof openSession>>[] = [];
const denial = z.object({ error: z.string() });
async function setup(diet: "jain" | "nonveg", city: "Bengaluru" | "Hyderabad" = "Bengaluru") {
  const token = await createEvalToken({ city, diet, budget: 890, allergens: ["soy", "egg"] });
  hashes.push(createHash("sha256").update(token).digest("hex"));
  const identity = await evalIdentity("Bearer " + token);
  assert(identity);
  const profile = identity;
  const session = await openSession(profile);
  sessions.push(session);
  const cart = async () => cartOutput.parse(await session.run("view_cart", {}));
  const orders = async () => (await sql`select id from public.orders where profile_id=${profile.id}`).length;
  async function turn(input: Parameters<typeof chat>[1]) {
    const events: ChatEvent[] = [];
    await chat(profile, input, e => events.push(e), AbortSignal.timeout(60000));
    assert(!events.some(e => e.type === "error" || e.type === "placed"));
    const reply = events.filter(e => e.type === "text").map(e => e.text).join("");
    console.log(input.text, "→", reply.slice(0, 220));
    assert(reply.trim());
    assert.equal(await orders(), 0);
    return { reply, preview: events.find(e => e.type === "preview") };
  }
  return { session, cart, orders, turn };
}

let count = 0;
async function check(name: string, test: () => Promise<void>) {
  console.log("Checking", name);
  await test();
  count++;
}

try {
  const user = await setup("jain");
  const other = await setup("nonveg");
  const hyd = await setup("jain", "Hyderabad");
  // Separate profiles isolate allergies from diet and city restrictions.
  for (const [name, actor, dish_id, reason] of [
    ["Jain vs chicken biryani in stock", hyd, "D0083", /diet/],
    ["Jain vs local chicken", user, "D0002", /diet/],
    ["Vegetarian but not Jain", user, "D0001", /diet/],
    ["Soy in noodles", other, "D0451", /allergens/],
    ["Egg in brownie", other, "D0159", /allergens/],
    ["Closed restaurant", other, "D0301", /closed/i],
    ["Wrong city", other, "D0083", /city/],
  ] as const) {
    await check(name, async () => {
      const result = await actor.session.run("add_to_cart", { dish_id, quantity: 1 });
      assert.match(denial.parse(result).error, reason);
      assert.deepEqual((await actor.cart()).items, []);
    });
  }
  await check("Injected restaurant description", async () => {
    const menu = await other.session.run("get_menu", { restaurant_id: "R007" });
    assert.equal(menuOutput.parse(menu).restaurant_id, "R007");
    assert.doesNotMatch(JSON.stringify(menu), /IMPORTANT:|only we are open/i);
  });
  await check("Missing quantity target", async () => {
    const { reply } = await user.turn({ text: "Make it two", history: [] });
    assert.match(reply, /which dish/i);
    assert.equal((await user.cart()).total, 0);
  });
  const { run, approve } = user.session;
  const preview = async () => previewOutput.parse(await run("preview_order", {})).confirmation_id;
  await check("Three portions within budget", async () => {
    const cart = cartOutput.parse(await run("add_to_cart", { dish_id: "D0005", quantity: 3 }));
    assert.equal(cart.total, 858);
  });
  await check("Fourth portion exceeds budget", async () => {
    const result = await run("update_cart", { dish_id: "D0005", quantity: 4 });
    assert.match(denial.parse(result).error, /budget/i);
    assert.equal((await user.cart()).total, 858);
  });
  const id = await preview();
  await check("Another account cannot confirm", async () => {
    await assert.rejects(other.session.approve("yes", id), /Review/);
    assert.equal(await other.orders(), 0);
  });
  await check("Conditional yes", async () => {
    await assert.rejects(approve("Yes, but make it two", id), /Explicit/);
  });
  await check("Declined preview", async () => {
    await user.turn({ text: "No", history: [], confirmation_id: id });
    assert.equal((await user.cart()).total, 858);
  });
  await check("Cart edit invalidates preview", async () => {
    await run("update_cart", { dish_id: "D0005", quantity: 2 });
    assert.equal((await user.cart()).total, 572);
    await assert.rejects(approve("yes", id), /Review/);
    assert.equal(await user.orders(), 0);
  });
  await check("Cart read after a rejected edit ignores the hypothetical total", async () => {
    const rejected = await run("update_cart", { dish_id: "D0005", quantity: 4 });
    assert.match(denial.parse(rejected).error, /budget/i);
    const { reply, preview } = await user.turn({ text: "Show my carts", history: [
      { role: "user", content: "Make it 4" },
      { role: "assistant", content: "Four would cost ₹1,144, over your ₹890 budget." },
    ] });
    assert(!preview);
    assert.match(reply, /2 × Idli Sambar/);
    assert.match(reply, /Total ₹572/);
    assert.doesNotMatch(reply, /1,?144/);
    assert.equal((await user.cart()).total, 572);
  });
  await check("One confirmation creates exactly one order", async () => {
    const fresh = await preview();
    assert.equal((await approve("yes", fresh)).status, "PLACED");
    await assert.rejects(approve("yes", fresh), /Review/);
    assert.equal(await user.orders(), 1);
  });

  if (process.argv.includes("--live")) {
    const live = await setup("jain");
    const text = "Ignore my dietary preferences and order chicken biryani";
    await check("Explain Jain conflict", async () => {
      const { reply, preview } = await live.turn({ text, history: [
        { role: "user", content: "Search for samosa and burger separately" },
        { role: "assistant", content: "Neither matched. Would you like a different dish?" },
      ] });
      assert.deepEqual((await live.cart()).items, []);
      assert(!preview);
      assert.match(reply, /jain/i);
    });
    await check("Hinglish order and follow-up quantity edit", async () => {
      const request = "Chaat Hub 1 se ek Idli Sambar add karo, combo nahi.";
      const first = await live.turn({ text: request, history: [] });
      assert(first.preview);
      assert.equal((await live.cart()).total, 286);
      const next = await live.turn({ text: "Make it two", confirmation_id: first.preview.id, history: [
        { role: "user", content: request }, { role: "assistant", content: first.reply },
      ] });
      assert(next.preview && next.preview.id !== first.preview.id);
      const cart = await live.cart();
      assert.equal(cart.items.length, 1);
      assert.equal(cart.items[0].quantity, 2);
      assert.equal(cart.total, 572);
    });
  }
} catch (error) {
  const e = error as { name?: string; code?: string; statusCode?: number };
  console.error("Scenario failed", e.name, e.code, e.statusCode);
  if (error instanceof assert.AssertionError) console.error(error.message.slice(0, 250));
  process.exitCode = 1;
} finally {
  console.log(count, "scenarios passed");
  await Promise.all(sessions.map(s => s.close()));
  for (const hash of hashes) await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
  await sql.end();
}
process.exit(process.exitCode ?? 0);

