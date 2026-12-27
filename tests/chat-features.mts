import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chat, type ChatEvent } from "../src/agent/genie.ts";
import { connectDatabase } from "../src/db/client.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { usualDish } from "../src/services/orders.ts";

const sql = connectDatabase().$client;
const url = "http://127.0.0.1:" + Number(process.env.TEST_PORT || 3000) + "/api";
const hashes: string[] = [];
async function account() {
  const token = await createEvalToken({ city:"Bengaluru", diet:"veg", allergens:[], budget:500 });
  hashes.push(createHash("sha256").update(token).digest("hex"));
  const authorization = "Bearer " + token;
  const user = await evalIdentity(authorization);
  assert(user);
  const get = (path: string) => fetch(url + path, {headers:{authorization},signal:AbortSignal.timeout(45000)});
  return {user,get};
}

try {
  const {user,get} = await account();
  const other = await account();
  assert.equal((await fetch(url + "/chat/context")).status,401);
  assert.equal((await usualDish(user)).dish,null);
  async function seed(id: string, age: number, cancelled = false) {
    const receipt = {restaurant:"Chaat Hub 1", address:"Private test address", items:[{dish_id:id}]};
    const [row] = await sql`insert into public.orders(profile_id, confirmation_id, receipt, placed_at, cancelled_at)
      values (${user.id},gen_random_uuid(),${JSON.stringify(receipt)}::jsonb,
      now() - ${age} * interval '1 second', case when ${cancelled} then now() end) returning id`;
    return row.id as string;
  }
  await seed("D0001",400);
  await seed("D0001",350);
  await seed("D0003",300);
  await seed("D0003",200,true);
  const active = await seed("D0003",0);
  const context = await (await get("/chat/context")).json();
  assert.deepEqual(context.active,[active]);
  assert.equal(context.dish.dish_id,"D0001");
  assert.equal(context.dish.times,2);
  assert.equal((await usualDish({...user,diet:"jain"})).dish?.dish_id,"D0003");
  assert.equal((await usualDish({...user,diet:"jain",allergens:["gluten"]})).dish,null);
  assert.equal((await usualDish({...user,budget:100})).dish,null);
  assert.equal((await usualDish({...user,city:"Mumbai"})).dish,null);
  assert.deepEqual(await (await other.get("/chat/context")).json(),{active:[],dish:null});
  console.log("Passed frequency, cancellations, profile changes and memory isolation.");

  const path = "/orders/"+active+"/events";
  assert.equal((await other.get(path)).status,404);
  assert.equal((await fetch(url+path)).status,401);
  const stream = await get(path);
  assert.match(stream.headers.get("content-type") ?? "",/text\/event-stream/);
  const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  async function nextStatus() {
    while (true) {
      const end = buffer.indexOf("\n\n");
      if (end < 0) {
        const {done,value} = await reader.read();
        if (done) return null;
        buffer += value;
        continue;
      }
      const frame = buffer.slice(0,end);
      buffer = buffer.slice(end+2);
      const data = frame.split("\n").find(line => line.startsWith("data: "));
      if (!data) continue;
      const event = JSON.parse(data.slice(6));
      assert.equal(event.order_id,active);
      assert(!frame.includes("address") && !frame.includes("receipt"));
      return event.status;
    }
  }
  const first = await nextStatus();
  assert(["PLACED","ACCEPTED","PREPARING"].includes(first));
  await sql`update public.orders set placed_at=now()-interval '92 seconds' where id=${active} and profile_id=${user.id}`;
  assert.equal(await nextStatus(),"OUT_FOR_DELIVERY");
  await sql`update public.orders set placed_at=now()-interval '125 seconds' where id=${active} and profile_id=${user.id}`;
  assert.equal(await nextStatus(),"DELIVERED");
  assert.equal(await nextStatus(),null);
  console.log("Passed authenticated stream, status changes and automatic close.");

  const events: ChatEvent[] = [];
  await chat(user,{text:"Order my usual",history:[]},e=>events.push(e));
  assert(events.some(e=>e.type==="preview"));
  assert(!events.some(e=>e.type==="placed"));
  assert.deepEqual(events.filter(e=>e.type==="tool").map(e=>e.name),
    ["view_cart","get_usual","add_to_cart","preview_order"]);
  assert.equal(events.filter(e=>e.type==="cart").at(-1)?.cart.items[0].dish_id,"D0003");
  console.log("Passed recency tie-break and preview without purchase.");
} finally {
  for (const hash of hashes) await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
  await sql.end();
}
process.exit(0);
