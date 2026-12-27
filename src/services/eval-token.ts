import { createHash, randomBytes } from "node:crypto";
import { connectDatabase } from "../db/client.ts";
import { evalSchema } from "../lib/profile.ts";
import type { z } from "zod";

let db: ReturnType<typeof connectDatabase> | undefined;
function database() {
  db ??= connectDatabase();
  return db.$client;
}

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createEvalToken(profile: z.infer<typeof evalSchema>) {
  const token = randomBytes(32).toString("hex");
  const sql = database();
  await sql`insert into public.profiles (diet, allergens, city, budget, token_hash, expires_at)
    values (${profile.diet}, ${profile.allergens}::text[], ${profile.city},
      ${profile.budget}, ${digest(token)}, now() + interval '24 hours')`;
  return token;
}

export async function evalIdentity(authorization: string | null) {
  const token = authorization?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!token) return null;
  const sql = database();
  const [row] = await sql`select id, diet, allergens, city, budget from public.profiles
    where token_hash = ${digest(token)} and expires_at > now() and user_id is null`;
  if (!row) return null;
  return { id: row.id as string, ...evalSchema.parse({
    diet: row.diet, allergens: row.allergens, city: row.city, budget: row.budget,
  }) };
}
