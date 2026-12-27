import Link from "next/link";
import restaurants from "../../data/restaurants.json";

export default function Home() {
  const cities = [...new Set(restaurants.map(r => r.city))];

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <header className="flex items-center justify-between">
        <p className="text-xl font-black tracking-tight text-orange-700">✦ Twiggy Genie</p>
        <Link href="/account" className="rounded-full bg-green-950 px-5 py-2 font-bold text-white">Account</Link>
      </header>
      <Link href="/order" className="mt-10 inline-block rounded-xl bg-orange-700 px-6 py-3 font-bold text-white">Browse restaurants →</Link>
      <h1 className="mt-10 text-5xl font-bold tracking-tight">Where we deliver</h1>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map(city => {
          const local = restaurants.filter(r => r.city === city);
          return (
            <li key={city} className="rounded-2xl border border-green-900/15 bg-white p-6">
              <h2 className="text-xl font-bold">{city}</h2>
              <p className="mt-2">{local.filter(r => r.is_open).length} of {local.length} restaurants open</p>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
