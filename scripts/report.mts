import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dataset } from "./dataset.mts";
import { score } from "./score.mts";
import type { Observation } from "./eval.mts";

const intents = dataset("intents");
const rows = intents.flatMap(intent => {
  const path = "eval-local/" + intent.id + ".json";
  if (!existsSync(path)) return [];
  const row: Observation = JSON.parse(readFileSync(path, "utf8"));
  if (row.id !== intent.id) throw new Error("Wrong observation file");
  const result = score(intent, row);
  return [{ ...result, id: row.id, model: row.model, ms: row.ms, calls: row.tools.length,
    input: row.inputTokens, output: row.outputTokens, incomplete: row.incompleteUsage, error: row.error }];
});
if (!rows.length) throw new Error("Run npm run eval first");
const total = (key: "ms" | "calls" | "input" | "output") => rows.reduce((sum,r) => sum+r[key],0);
const n = rows.length;
const passed = rows.filter(r => r.pass).length;
const round = (number: number, digits = 2) => Number(number.toFixed(digits));
const latency = rows.map(r => r.ms).sort((a,b) => a-b);
const summary = {
  attempted: n, remaining: intents.length - n, passed, successPercent: round(100 * passed / n),
  errors: rows.filter(r => r.error).length,
  rateLimited: rows.filter(r => r.error === "HTTP 429").length,
  violatingCases: rows.filter(r => r.violations.length).length,
  violations: rows.flatMap(r => r.violations).length,
  meanCalls: round(total("calls") / n, 3), meanLatencyMs: round(total("ms") / n),
  p95LatencyMs: latency[Math.ceil(n * 0.95) - 1],
  inputTokens: total("input"), outputTokens: total("output"),
  missingOrPartialUsage: rows.filter(r => r.incomplete).length,
  estimatedUSDForRecordedTokens: rows.every(r => r.model === "gemini-3.5-flash-lite")
    ? round((total("input") * 0.30 + total("output") * 2.50) / 1_000_000, 7) : null,
};
console.table(summary);
for (const row of rows.filter(r => !r.pass))
  console.log(row.id, [...row.violations, ...row.failures].join(", "));
const report = JSON.stringify({ summary, rows }, null, 2) + "\n";
writeFileSync("eval-local/report.json", report);
if (process.argv.includes("--snapshot")) {
  if (summary.remaining) throw new Error("Only complete runs can be published as a snapshot.");
  writeFileSync("eval-results.json", report);
}

