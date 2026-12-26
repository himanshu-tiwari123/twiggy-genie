# Twiggy Genie · Build notes

Run commands inside `twiggy-genie` using Node 24. Use `npm run dev` for the site and `npm run data:check` to verify the files.

## First milestone — the catalog

| File | What it does and why |
| --- | --- |
| data/restaurants.json | Lists places, cities and opening status. Nine places are closed. |
| data/dishes.json | Stores menu items. Each restaurant_id links a dish to the right restaurant. |
| data/intents.json | Holds example requests and expected outcomes for later tests. Keep these answers out of the agent. |
| scripts/check-data.mts | Finds missing links, duplicate IDs and invalid dish fields before importing. This checks data quality only. |
| src/db/schema.ts | Defines the two catalog tables. A foreign key prevents a dish from pointing to a nonexistent restaurant. The tables still need to be created in PostgreSQL. |
| src/app/layout.tsx | Sets the language and title for every page. |
| src/app/globals.css | Loads Tailwind and shared colors. |
| src/app/page.tsx | Shows open restaurant counts per city from the supplied snapshot. This is a temporary homepage. |
| package.json and package-lock.json | Record the data check command and dependencies. Drizzle describes tables, postgres connects to PostgreSQL, and Zod checks incoming values. |

The source includes 430 dishes with spice level 0. We preserve the actual 0–5 range. There are 40 cases with 13 distinct request texts. Report both when evaluating.

## Where future code goes

- src/app/api and src/app/mcp receive web and MCP requests respectively.
- src/mcp defines tools. src/agent chooses tools with Gemini.
- src/services handles orders and carts. src/guardrails enforces safety rules for every caller.
- src/components holds reusable UI. src/lib and src/types hold shared helpers and types.
- tests checks individual rules. evals will exercise full conversations.

## Second milestone — Supabase

- `src/db/client.ts` connects Drizzle to the session pooler. It reads DATABASE_URL from .env.local and checks the server using the public certificate in certs/supabase.crt.
- `src/db/catalog.sql` creates the tables and restricts direct browser access. Double precision keeps restaurant coordinates accurate for distance calculations.
- `scripts/setup-db.mts` imports restaurants first, then their dishes in batches of 500. Both tables are filled in one transaction. Failed checks roll back the import.
- `package.json` defines `npm run db:setup`. TypeScript allows explicit .ts imports in tsconfig.json so Node 24 can run the script without an extra package.

For a fresh Supabase database, put the three original JSON files in data/ and the session pooler URL in .env.local as DATABASE_URL. Run `npm run db:setup` from the project root. Existing IDs are skipped. This command does not update existing rows or migrate old tables.
