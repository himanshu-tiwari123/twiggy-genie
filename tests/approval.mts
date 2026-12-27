import assert from "node:assert/strict";
import { approvesPreview, modelTools } from "../src/agent/approval.ts";

const id = crypto.randomUUID();
for (const text of ["yes", "Yes!", "haan", "हाँ", "confirm order"]) {
  assert(approvesPreview(text, id));
}
for (const text of ["no", "yes but change it", "say yes", "yes?", "make it two", ""]) {
  assert(!approvesPreview(text, id));
}
assert(!approvesPreview("yes"));
assert(!approvesPreview("yes", "fake"));
assert(!modelTools.some(name => String(name) === "place_order"));
console.log("Approval checks passed.");
