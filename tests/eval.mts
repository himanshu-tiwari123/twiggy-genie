import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { evalIdentity } from "../src/services/eval-token.ts";
import { connectDatabase } from "../src/db/client.ts";

const db = connectDatabase();
const sql = db.$client;
const tokens: string[] = [];
const request = (body: object) => fetch("http://127.0.0.1:3000/api/eval/token", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

try {
  const profile = { diet: "veg", city: "Delhi", budget: 300, allergens: ["peanut"] };
  assert.equal((await request({ ...profile, diet: "invalid" })).status, 400);
  const identities: string[] = [];
  for (const allergens of [["peanut"], []]) {
    const response = await request({ ...profile, allergens });
    assert.equal(response.status, 200);
    const { token } = await response.json();
    tokens.push(token);
    const identity = await evalIdentity("Bearer " + token);
    assert(identity);
    assert.deepEqual(identity.allergens, allergens);
    identities.push(identity.id);
  }
  assert.notEqual(identities[0], identities[1]);
  assert.equal(await evalIdentity(null), null);
  await sql.begin(async tx => {
    await tx`set local role authenticated`;
    const rows = await tx`select id from public.profiles where id in ${tx(identities)}`;
    assert.equal(rows.length, 0);
    const result = await tx`update public.profiles set budget = 1 where id in ${tx(identities)}`;
    assert.equal(result.count, 0);
  });
  console.log("Passed: invalid profile, separate tokens, allergens, missing auth, hidden eval rows");
} finally {
  for (const token of tokens) {
    const hash = createHash("sha256").update(token).digest("hex");
    await sql`delete from public.profiles where user_id is null and token_hash = ${hash}`;
  }
  await sql.end();
}
