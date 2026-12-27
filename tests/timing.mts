import assert from "node:assert/strict";
import { deliveryTiming, lifecycle } from "../src/services/lifecycle.ts";

const placed = "2026-12-27T23:59:00+05:30";
for (const [age, status, countdown] of [
  [0, "PLACED", "2m 00s"], [30, "ACCEPTED", "1m 30s"],
  [60, "PREPARING", "1m 00s"], [90, "OUT_FOR_DELIVERY", "30s"],
  [119, "OUT_FOR_DELIVERY", "1s"], [120, "DELIVERED", "0s"], [180, "DELIVERED", "0s"],
] as const) {
  const timing = deliveryTiming(placed, age);
  assert.equal(timing.arrival.getTime(), Date.parse("2026-12-28T00:01:00+05:30"));
  assert.equal(timing.countdown, countdown);
  assert.equal(lifecycle(age, false).status, status);
  assert.equal(lifecycle(age, true).status, "CANCELLED");
}
console.log("Passed countdown, midnight rollover, delivery stages and cancellation.");
