import { readFileSync } from "node:fs";
import { connectDatabase } from "../src/db/client.ts";

const db = connectDatabase();
try {
  await db.$client.begin(async tx => {
    await tx.unsafe(readFileSync("src/db/profiles.sql", "utf8"));
  });
  console.log("Created profiles with owner-only access.");
} catch (error) {
  console.error("Profile migration failed", (error as {code?: string}).code);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
