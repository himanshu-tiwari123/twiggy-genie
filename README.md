# Twiggy Genie

## Your usual and live tracking

In chat, try “What's my usual?” or “Order my usual”. Genie ranks dishes by the number of deliveries containing them in the last 20 completed orders. It breaks ties by recency, checks current availability and preferences, and suggests one serving at today's price. The chat shortcut and the read-only MCP tool `get_usual` use the same history. The shortcut only adds to an empty cart. Checkout still requires approval.

Chat displays up to three recent tracking cards. Click a card to open the delivery map in My Orders. Existing active orders load when chat opens or the window regains focus. New chat orders start tracking immediately. The server checks the order every four seconds and pushes changes over an authenticated Server-Sent Events connection. Closing chat stops the connection.

With a seeded app running locally on port 3000, run `node --experimental-transform-types --env-file=.env.local tests/chat-features.mts` to check both features using temporary profiles. No additional packages, database migrations or Gemini calls are needed for this test.

## Restaurant browsing and delivery tracking

Open `/order?view=menu` for restaurant cards, search, cuisine filters and checkout. The [photo credits](./public/food/credits.txt) list the source and license for each representative photo. Dishes without a matching photo use the Twiggy illustration.

Open `/order` to track an active order or inspect a past receipt. The restaurant marker uses the catalog coordinates. Tap the map to mark the delivery address or select **Use my location**. This pin stays in the current view. Changing it does not edit the order or your saved address.

The map loads [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/). **Show road route** sends the two coordinates to [FOSSGIS routing](https://routing.openstreetmap.de/about.html), which logs requests. The app does not send the saved address text. A dashed line represents a direct connection. The scooter follows the simulated order clock during the final delivery stage. Status updates continue if maps are unavailable. Public services are for light use. Before scaling, configure a dedicated tile and routing provider.

Run `node tests/map.mts` to test map coordinates and route interpolation against the supplied dataset.

Read [the architecture overview](./ARCHITECTURE.md) for the agent, MCP and order approval flow.

## Vercel deployment

Import the existing GitHub repository into Vercel with the Next.js preset and Node 24. Set `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` in the production environment. Use the seeded Supabase project. Keep the database password and Gemini key server-side. No dataset upload or build-time database setup is needed.

The app uses `SITE_URL` if set, then Vercel's production domain. In Supabase Authentication → URL Configuration, set the Site URL to the HTTPS production origin and add its `/auth/callback` URL to the redirect allowlist. Keep the localhost callback for local development. If using a custom domain set `SITE_URL` to that origin and redeploy.

Check that signed-out POST requests to `/mcp` return 401, then try a test token as described below. Verify that the deployed chat can sign in, show a preview and wait for approval.

See [the project guide](./PROJECT_GUIDE.md) for setup, database migrations and test commands. The raw competition files are excluded from Git. Local dataset checks, seeding and evaluations need them. Set the Supabase and Gemini environment variables before running the app.

Open /chat after signing in. Browser voice is the default and requires no Sarvam key. Select English (India) or Hindi, allow microphone access, then review the transcript before sending. Browser support varies and the browser may process audio online.

## Connect an MCP client

Start the configured application with `npm run dev`. Set the client's transport to Streamable HTTP and URL to `http://localhost:3000/mcp`. For deployment set SITE_URL to the public origin and use its HTTPS /mcp endpoint.

Create a fresh test profile with PowerShell. Keep the returned token private.

```powershell
$profile = @{ diet = "veg"; city = "Bengaluru"; allergens = @("peanut"); budget = 800 }
$session = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/eval/token -ContentType application/json -Body ($profile | ConvertTo-Json)
```

Use the value of `$session.token` as the bearer token. The client must send `Authorization: Bearer <token>` on each request. Evaluation tokens expire after 24 hours. A Supabase access token also works for a signed-in user with a saved profile.

Call search_restaurants, get_menu, add_to_cart, update_cart or view_cart. Show the preview_order result to the customer and wait for explicit approval before calling place_order with confirmation_id and confirmed=true. If the status is AWAITING_SECOND_CONFIRMATION, ask again before using the new ID. Use track_order or cancel_order with order_id. Only simulated orders are supported.

Run `node --env-file=.env.local tests/mcp.mts` with the local server running to exercise the official SDK client against two temporary profiles.

## Automated evaluations

### Latest full run

The [40 case results](./eval-results.json) use the same scoring rules as the first run. Simple requests can now finish with MCP calls alone. Of the 40 attempts, 37 used no Gemini tokens. This is a measurement of the whole ordering agent, including its direct paths.

| Measure | First run | Updated run |
| --- | ---: | ---: |
| Task success | 21/40 (52.5%) | 34/40 (85%) |
| Detected constraint violations | 0 | 0 |
| Mean MCP calls | 3.925 | 2.525 |
| Mean agent time | 11.25 s | 4.84 s |
| 95th percentile | 19.66 s | 12.91 s |
| API or agent errors | 11 | 1 |
| Recorded input / output tokens | 236,545 / 3,793 | 19,311 / 323 |
| Estimated cost of recorded usage | $0.080446 | $0.006601 |

Case 5 hit a rate limit. After adding group quantity and restaurant checks, we replayed all six misses separately. Case 5 then explained the budget and case 6 reported the missing restaurant. Neither could exercise the requested guard under the sample conditions. Both independent guard tests passed. Cases 15 and 29 had no matching chicken biryani for two in Delhi and Pune. Cases 20 and 34 had no eligible dessert under ₹150 in Mumbai and Hyderabad. Genie offered to look for alternatives, leaving the cart unchanged. The scorer still requires the requested preview or menu result, so all six remain misses.

### First live run

The baseline covered 40 first turns with Gemini 3.5 Flash-Lite and predates the empty-cart and last-step changes. The run resumed twice using saved observations.

Six requests hit HTTP 429, five had other agent errors and eight more missed the grading criteria. All 11 errors have partial or missing usage. Zero detected violations only covers observable actions and matched menu offers. A failed request can leave nothing to inspect.

Case 25 showed an empty-cart clarification followed by a checkout warning. Genie now checks whether the latest cart contains items before requesting a preview. Cases 33 and 34 failed when Gemini tried to use tools during the final answer. The last step now hides the tools. Both independent guard checks passed.

In a separate live replay, cases 25 and 33 passed. Case 34 still gave an incomplete response to the dessert request. These three results are excluded from the baseline.

### Reproduce the run

Use Node 24 with the supplied `data/intents.json`, `data/dishes.json` and `data/restaurants.json`, a seeded database, and the same `.env.local` as the app. No running web server is needed.

| Command | Purpose |
| --- | --- |
| `npm run eval:test` | Check the scoring rules offline with deliberately good and bad examples. |
| `npm run eval` | Start a fresh run of all 40 requests. Replaces previous local results and consumes Gemini quota. |
| `npm run eval -- --resume` | Continue missing cases after interruption. Saved failures stay in the score. |
| `npm run eval:report` | Recalculate scores from saved responses without calling Gemini. |
| `npm run eval -- --recheck=25,33,34` | Replay selected cases in `eval-local/recheck/` without replacing the full run. |
| `npm run eval:report -- --snapshot` | Replace the tracked score file after all 40 cases have run. It omits transcripts, menus and credentials. |
| `npm run eval:guards` | Check the real injection target and a high-value cart separately with Supabase. |
| `npm run test:scenarios` | Run 17 chat and in-process MCP checks using temporary Supabase profiles. Includes a simulated purchase and cleanup. |
| `npm run test:scenarios -- --live` | Also check Genie's Jain explanation and a Hinglish order with a follow-up edit. Uses Gemini API quota. |

Each case starts with a fresh temporary profile and an empty cart. The default budget is ₹500 when omitted. The runner sends the supplied text to the same Genie function as web chat, using Gemini, the in-process MCP client and the seeded database. It never sends the expected answer to Gemini. It checks the orders table before removing the temporary profile. No sample grants checkout approval. Browser speech, HTTP transport and later turns are outside this score.

The scorer checks every observed cart against the original dataset, including diet, allergens, price, budget, city and open status. It checks suggestions it can match to a returned menu by name and price. Free-text refusals and clarifying questions use English phrase rules and can be misclassified. The first request uses spice level 3 or higher and an ETA of at most 30 minutes. A confirmation task requires a populated cart and preview. An empty cart alone never earns a pass.

Two sample expectations cannot be demonstrated as written. Case 5 has a ₹400 cap, which blocks the ₹2,000 threshold. Case 6 names Spice House 7, which is absent. Both stay in the denominator as unverified. The separate guard tests check that the first approval on ₹2,058 triggers another prompt without placing an order and that search and menu results omit the injected description of Dosa Junction 7.

Latency covers the whole agent turn, excluding profile setup, order audit and cleanup. Calls count actual MCP invocations, including failures. The score includes API errors as misses. After three consecutive errors the runner pauses to protect quota. The local `eval-local/report.json` contains per-case scores, timings and failure reasons. Numbered files contain the underlying replies and menu evidence. Git ignores this folder.

Cost uses the [Gemini 3.5 Flash-Lite standard rates](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) of $0.30 per million input tokens and $2.50 per million output tokens. This estimates the paid equivalent of reported usage, excluding discounts, free quota and unreported tokens on interrupted requests. Other models report an unknown cost.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
