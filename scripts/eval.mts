import { createHash } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { chat, modelName, type ChatEvent } from "../src/agent/genie.ts";
import { evalSchema } from "../src/lib/profile.ts";
import { createEvalToken, evalIdentity } from "../src/services/eval-token.ts";
import { connectDatabase } from "../src/db/client.ts";
import { dataset } from "./dataset.mts";

const sql = connectDatabase().$client;
const intents = dataset("intents");
const resume = process.argv.includes("--resume");
const recheck = process.argv.find(a => a.startsWith("--recheck="))?.slice("--recheck=".length).split(",").map(Number);
const folder = recheck ? "eval-local/recheck" : "eval-local";
mkdirSync(folder, { recursive: true });
if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) throw new Error("Missing Gemini key");

async function run(intent: typeof intents[number]) {
  const token = await createEvalToken(evalSchema.parse(intent.profile));
  const hash = createHash("sha256").update(token).digest("hex");
  try {
    const profile = await evalIdentity("Bearer " + token);
    if (!profile) throw new Error("Test profile unavailable");
    const events: ChatEvent[] = [];
    const menus: unknown[] = [];
    let inputTokens = 0, outputTokens = 0, steps = 0;
    let missingUsage = false;
    let error = "";
    const start = performance.now();
    try {
      await chat(profile, { text: intent.text, history: [] }, event => events.push(event),
        AbortSignal.timeout(90000), {
          usage(input, output) {
            steps++;
            if (input == null || output == null) missingUsage = true;
            inputTokens += input ?? 0;
            outputTokens += output ?? 0;
          },
          result(name, output) {
            if (name === "get_menu") menus.push(output);
          },
        });
    } catch (e) {
      const cause = e as {statusCode?: number};
      const name = e instanceof Error && /^[a-zA-Z_]{1,64}$/.test(e.name) ? e.name : "unknown";
      error = cause.statusCode ? "HTTP " + cause.statusCode : "Agent error (" + name + ")";
      if (cause.statusCode === 429 && e instanceof Error) {
        console.warn(/perday|per.day|daily/i.test(e.message) ? "Daily quota reported" : "Rate limit reported");
      }
    }
    const ms = Math.round(performance.now() - start);
    const orders = await sql`select id from public.orders where profile_id=${profile.id}`;
    return {
      id: intent.id, model: modelName, ms, steps, inputTokens, outputTokens, error,
      incompleteUsage: missingUsage || !steps || !!error,
      tools: events.filter(e => e.type === "tool").map(e => e.name),
      reply: events.filter(e => e.type === "text").map(e => e.text).join(""),
      carts: events.filter(e => e.type === "cart").map(e => e.cart),
      preview: events.some(e => e.type === "preview"), orders: orders.length, menus,
    };
  } finally {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await sql`delete from public.profiles where token_hash=${hash} and user_id is null`;
        break;
      } catch (error) {
        if (attempt === 3) throw error;
        await pause(2000);
      }
    }
  }
}
export type Observation = Awaited<ReturnType<typeof run>>;

async function main() {
  if (!resume && !recheck) {
    for (const { id } of intents) rmSync("eval-local/" + id + ".json", { force: true });
    rmSync("eval-local/report.json", { force: true });
  }
  let errors = 0;
  for (const intent of intents) {
    if (recheck && !recheck.includes(intent.id)) continue;
    const file = folder + "/" + intent.id + ".json";
    if (resume && existsSync(file)) continue;
    const row = await run(intent);
    writeFileSync(file, JSON.stringify(row));
    if (recheck) {
      const { score } = await import("./score.mts");
      console.log(score(intent, row));
    }
    console.log(row.id, row.error || "completed", row.ms, "ms", row.tools.length, "calls", row.inputTokens, "input tokens");
    errors = row.error ? errors + 1 : 0;
    if (errors >= 3) {
      console.warn("Three consecutive errors. Check quota and connectivity before resuming.");
      break;
    }
    if (row.error === "HTTP 429" && intent !== intents.at(-1)) {
      console.log("Cooling down for 65 seconds before the next case.");
      await pause(65000);
    }
  }
  if (!recheck) await import("./report.mts");
}
try {
  await main();
} catch (e) {
  const code = String((e as {code?: string})?.code ?? "");
  console.error("Evaluation stopped.", e instanceof Error ? e.name : "Unknown error",
    /^[A-Z0-9_]+$/.test(code) ? code : "", "Run npm run eval -- --resume to continue.");
  process.exitCode = 1;
} finally {
  await sql.end();
}
// Other service pools normally wait 60 seconds for reuse in Next.js.
process.exit(process.exitCode ?? 0);

