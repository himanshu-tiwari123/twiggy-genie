import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export function connectDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL");
  const client = postgres(url, {
    max: 1,
    idle_timeout: 60,
    connect_timeout: 25,
    ssl: { ca: readFileSync("certs/supabase.crt", "utf8"), rejectUnauthorized: true },
    onnotice: () => {},
  });
  return drizzle(client);
}
