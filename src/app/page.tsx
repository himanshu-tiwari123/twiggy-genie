import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { connectDatabase } from "@/db/client";
import { cities } from "@/lib/profile";

let db: ReturnType<typeof connectDatabase> | undefined;
async function Availability() {
  await io();
  if (!process.env.DATABASE_URL) return <p>{cities.join(" · ")}</p>;
  db ??= connectDatabase();
  const places = await db.$client`select city, count(*)::int as total,
    count(*) filter (where is_open)::int as available
    from public.restaurants group by city order by city`.catch(() => []);
  if (!places.length) return <p>{cities.join(" · ")}</p>;
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {places.map(({ city, available, total }) => (
        <li key={city} className="rounded-2xl border border-green-900/15 bg-white p-6">
          <h2 className="text-xl font-bold">{city}</h2>
          <p className="mt-2">{available} of {total} restaurants open</p>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <header className="flex items-center justify-between">
        <p className="text-xl font-black tracking-tight text-orange-700">✦ Twiggy Genie</p>
        <Link href="/account" className="rounded-full bg-green-950 px-5 py-2 font-bold text-white">Account</Link>
      </header>
      <Link href="/chat" className="mt-10 mr-5 inline-block rounded-xl bg-orange-700 px-6 py-3 font-bold text-white">Ask Genie ✦</Link>
      <Link href="/order" className="inline-block py-3 font-bold">Browse restaurants →</Link>
      <h1 className="mt-10 text-5xl font-bold tracking-tight">Where we deliver</h1>
      <Suspense fallback={<p>{cities.join(" · ")}</p>}><Availability /></Suspense>
    </main>
  );
}
