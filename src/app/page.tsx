import Link from "next/link";
import { Header, Icon } from "./brand";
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
    <ul className="cities grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {places.map(({ city, available, total }) => (
        <li key={city} className="rounded-2xl border border-green-900/15 bg-white p-6">
          <h2><Icon name="pin"/>{city}</h2>
          <p>{available} of {total} restaurants open</p>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="shell">
      <Header page="home"/>
      <section className="feast hero">
        <div className="eyebrow"><Icon name="spark"/> Your AI food assistant</div>
        <h1>Good food,<br/><em>just ask.</em></h1>
        <p>Tell Genie what you crave, what to avoid, and how much you want to spend.</p>
        <div className="actions"><Link href="/chat">Ask Genie <Icon name="arrow"/></Link>
          <Link href="/order?view=menu">Explore menus</Link></div>
      </section>
      <h2 className="display my-6">Where we deliver</h2>
      <Suspense fallback={<p>{cities.join(" · ")}</p>}><Availability /></Suspense>
    </main>
  );
}
