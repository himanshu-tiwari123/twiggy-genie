# Twiggy Genie

See [the project guide](./PROJECT_GUIDE.md) for setup, database migrations and test commands. The raw competition files are excluded from Git. Only local dataset checks and seeding need them. Set the Supabase and Gemini environment variables before running the app.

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
