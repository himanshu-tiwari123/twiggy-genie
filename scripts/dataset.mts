import { readFileSync } from "node:fs";
import type { restaurants, dishes } from "../src/db/schema.ts";

type Dataset = {
  restaurants: (typeof restaurants.$inferInsert)[];
  dishes: (typeof dishes.$inferInsert)[];
  intents: { id: number; profile: { city: string }; text: string; expect: Record<string, unknown> }[];
};

// Raw competition data is needed only while checking or seeding a local copy.
export function dataset<K extends keyof Dataset>(name: K): Dataset[K] {
  return JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
}
