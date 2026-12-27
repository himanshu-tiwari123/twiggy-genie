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

## Third milestone — email authentication

In Supabase, open Connect. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local. Use the HTTPS project URL and the sb_publishable_ key. Keep DATABASE_URL separate. Restart the dev server after editing these fields. Rebuild before running a production server.

- `src/lib/supabase/config.ts` checks the public settings. `server.ts` creates a separate Supabase client per request so users do not share sessions.
- `src/app/login/page.tsx` displays the login screen. `login-form.tsx` switches between signup and login. `actions.ts` validates inputs and calls Supabase on the server.
- `src/proxy.ts` refreshes session cookies. `src/app/account/page.tsx` asks Supabase to verify the user before displaying their email.
- `src/app/page.tsx` links to Account. Signed-out visitors go to /login.

### Email links and Google

1. In Supabase → Authentication → URL Configuration, allow `http://localhost:3000/auth/callback`. Set the local Site URL to `http://localhost:3000`. For deployment, set SITE_URL in the app to the deployed origin, update the Supabase Site URL and allow the deployed callback too.
2. Use the default confirmation and magic link templates with the ConfirmationURL variable. Password signup confirms the address once. The passwordless option sends a fresh link for each login. Supabase’s default sender only delivers to team members. Configure custom SMTP for other addresses.
3. For Google, open Supabase Authentication → Providers → Google. Copy its callback URL. Create a Web application OAuth client in Google Cloud with that exact authorized redirect URI and your app origin as an authorized JavaScript origin. Save the client ID and secret in Supabase and enable Google. If Google is in testing mode, add test users. Keep the secret out of project files.

The login page checks provider settings before offering Google. Both email and Google return to `src/app/auth/callback/route.ts`, which exchanges a short-lived code for session cookies. Open email links in the browser that requested them.

Test each method at /login. After signing in, reload /account and check the email. Sign out and revisit /account to confirm it redirects to /login.

Google is paused. Set ENABLE_GOOGLE=true after configuring the provider to show the button.

### Profiles and evaluation

- Run `node --env-file=.env.local scripts/profiles.mts` once on a fresh database. Already applied to the current project. The SQL limits users to their own profile.
- The account form saves address, city, diet, allergens and budget. The server obtains the user ID from Supabase. The shared validation rules are in src/lib/profile.ts.
- POST /api/eval/token with JSON such as `{"diet":"veg","city":"Delhi","allergens":["peanut"],"budget":500}`. Each call creates an independent evaluation profile and returns a bearer token valid for 24 hours. Only the token hash is stored. The MCP endpoint is still pending.
- Run `node tests/password.mts` for simulated signup and login. Run `node --env-file=.env.local tests/eval.mts` against the local development server on port 3000 for the live database checks. It removes its temporary profiles.
