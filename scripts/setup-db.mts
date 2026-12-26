import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { connectDatabase } from "../src/db/client.ts";
import { restaurants, dishes } from "../src/db/schema.ts";
import places from "../data/restaurants.json" with { type: "json" };
import menu from "../data/dishes.json" with { type: "json" };

const db = connectDatabase();
try {
  const result = await db.transaction(async tx => {
    // Only execute the checked-in migration. Dataset values use parameters.
    const migration = readFileSync("src/db/catalog.sql", "utf8");
    for (const statement of migration.split(";")) {
      if (statement.trim()) await tx.execute(sql.raw(statement));
    }
    await tx.insert(restaurants).values(places).onConflictDoNothing();
    for (let i = 0; i < menu.length; i += 500) {
      await tx.insert(dishes).values(menu.slice(i, i + 500)).onConflictDoNothing();
    }

    const counts = await tx.execute(sql`
      SELECT r.id, count(d.id)::int AS size
      FROM public.restaurants r LEFT JOIN public.dishes d ON d.restaurant_id = r.id
      GROUP BY r.id
    `);
    assert.equal(counts.length, places.length);
    assert(counts.every(row => row.size === 25));
    return { restaurants: counts.length, dishes: counts.reduce((n, r) => n + Number(r.size), 0) };
  });
  console.log("Catalog verified", result);
} catch (error) {
  // Avoid logging connection details or query parameters.
  const cause = error instanceof Error && error.cause ? error.cause : error;
  console.error("Setup failed", (cause as { code?: string }).code ?? "Check database configuration");
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
