# How Twiggy Genie works

## One ordering path

The Next.js chat page sends messages to `/api/chat`. This route requires a signed-in user with a saved profile. It streams text, tool names, cart updates and checkout previews back to the browser. Browser voice input produces editable text before sending.

The agent reads the current cart first. For a new conversation it can answer simple questions, check saved allergies and look up a cuisine or a quantity directly. It sends complex requests and follow-up edits to Gemini. Both paths use the same MCP tools. A direct lookup can therefore finish without a model request. A direct refusal never changes the cart.

## Tools and identity

The browser agent uses the official MCP client with an in-memory connection. External clients use Streamable HTTP at `/mcp`. Both create the same server for a single authenticated customer. The server supplies the customer ID so callers cannot choose another user's cart. A temporary evaluation token is scoped to a new profile and cannot be used to spend the web app's Gemini quota.

The commerce services use PostgreSQL via Supabase. Menu queries check city, open status, dietary restrictions, listed allergens, budget and optional filters. ETA includes preparation and estimated travel from the restaurant to the supplied location or the city centre. Tool outputs exclude free-form restaurant descriptions.

## Checkout

Cart writes lock the profile, recalculate totals and roll back on a conflict. A preview binds a short-lived ID to that user and a snapshot of the cart and preferences. Edits invalidate prior previews. The web model cannot call placement. The agent accepts an explicit approval with the current ID and the database consumes it once. Above ₹2,000 the first approval returns a new ID for a second approval. Orders are simulated and their status advances with elapsed time.

## Preference memory and live updates

Preference memory is calculated from a user's delivered receipts at request time. The database filters by profile, current restaurant city, open status and price. The existing dietary checks then remove unsuitable dishes. The response contains only the selected menu item and its frequency. No address or full order history goes to the model.

The browser opens `/api/orders/[id]/events` for tracked orders. Every lookup includes the authenticated profile ID and order ID. The server uses the same lifecycle clock as My Orders and sends only the restaurant name, order ID, status and timing. Browser EventSource reconnects on stream rotation. Delivery, cancellation and component cleanup stop the subscription.

## Verification

The evaluation runner uses isolated profiles and the actual chat and MCP code. It records responses and tool calls locally, checks for premature orders and removes each temporary profile. The tracked report contains scores and timings. See the README for commands, limitations and results.
