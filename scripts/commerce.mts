import { readFileSync } from "node:fs";
import { connectDatabase } from "../src/db/client.ts";

const sql = connectDatabase().$client;
try {
  await sql.begin(async tx => {
    await tx.unsafe(readFileSync("src/db/commerce.sql", "utf8"));
  });
  console.log("Created cart_items, order_previews and orders.");
} catch (error) {
  console.error("Commerce migration failed", (error as {code?: string}).code);
  process.exitCode = 1;
} finally {
  await sql.end();
}
