import assert from "node:assert/strict";
import { nearby, project, unproject, position } from "../src/app/order/geo.ts";
import { dataset } from "../scripts/dataset.mts";

for (const restaurant of dataset("restaurants")) {
  for (const zoom of [9,12,16,18]) {
    const recovered = unproject(project(restaurant,zoom),zoom);
    assert(Math.abs(recovered.lat-restaurant.lat)<1e-8);
    assert(Math.abs(recovered.lng-restaurant.lng)<1e-8);
  }
}
const path = [{x:0,y:0},{x:0,y:0},{x:0,y:3},{x:7,y:3}];
assert.deepEqual(position(path,0),path[0]);
assert.deepEqual(position(path,.5),{x:2,y:3});
assert.deepEqual(position(path,1),path.at(-1));
assert.deepEqual(position(path,1.2),path.at(-1));
assert(!nearby({lat:17.36,lng:78.47},{lat:13,lng:77}));
console.log("Passed map projection, route interpolation and out-of-area checks.");
