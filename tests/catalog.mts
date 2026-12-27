import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { allowedDish } from "../src/guardrails/diet.ts";
import { filters, travelMinutes } from "../src/services/catalog.ts";
import { connectDatabase } from "../src/db/client.ts";

const food = { veg_type: "veg", jain_friendly: false, allergens: ["peanut"] };
assert(!allowedDish({diet:"jain", allergens:[]}, food));
assert(!allowedDish({diet:"veg", allergens:["peanut"]}, food));
assert(allowedDish({diet:"eggetarian", allergens:[]}, {...food, veg_type:"egg"}));
assert(!filters.safeParse({lat: 12}).success);
const a = {lat: 0, lng:0};
assert.equal(travelMinutes(a,a),0);
assert.equal(travelMinutes(a,{lat:0,lng:0.01}),4);

const api = "http://127.0.0.1:3000/api";
const endpoint = api + "/restaurants";
assert.equal((await fetch(endpoint)).status, 401);
const response = await fetch(api + "/eval/token", {
  method:"POST", headers: {"Content-Type":"application/json"},
  body: JSON.stringify({diet:"veg", city:"Delhi", budget:300, allergens:["peanut"]}),
});
assert.equal(response.status,200);
const {token} = await response.json();
const get = (path: string) => fetch(endpoint + path, { headers: { Authorization: "Bearer " + token } });
try {
  assert.equal((await get("?city=Pune")).status,400);
  assert.equal((await get("/R039/menu")).status,409);
  assert.equal((await get("/R001/menu")).status,404);
  const query = "?max_price=500&min_rating=3&min_spice=1&max_eta=90";
  const search = await get(query);
  assert.equal(search.status,200);
  const { restaurants, eta_basis } = await search.json();
  assert.equal(eta_basis,"city_estimate");
  assert(restaurants.length);
  for (const row of restaurants) {
    assert.equal(row.city,"Delhi");
    assert(!("description" in row));
    assert(row.rating >= 3 && row.from_price <= 300 && row.fastest_eta <= 90);
  }
  const menu = await get("/" + restaurants[0].id + "/menu" + query);
  assert.equal(menu.status,200);
  const { dishes } = await menu.json();
  assert.equal(dishes.length, restaurants[0].matches);
  for (const d of dishes) {
    assert.equal(d.veg_type,"veg");
    assert(!d.allergens.includes("peanut"));
    assert(d.price <= 300 && d.spice_level >= 1 && d.eta_minutes <= 90);
  }
  console.log("Catalog checks passed", restaurants.length, "restaurants,", dishes.length, "menu items");
} finally {
  const sql = connectDatabase().$client;
  const hash = createHash("sha256").update(token).digest("hex");
  await sql`delete from public.profiles where user_id is null and token_hash = ${hash}`;
  await sql.end();
}
