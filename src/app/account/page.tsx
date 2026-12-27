import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { ProfileForm } from "./profile-form";

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <Link href="/" className="font-bold text-orange-800">✦ Twiggy Genie</Link>
      <Suspense fallback={<p>Checking your account…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  // Supabase checks session expiry against the current time on each request.
  await io();
  const client = await authClient();
  if (!client) redirect("/login");
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await client.from("profiles")
    .select("diet, city, address, allergens, budget")
    .eq("user_id", user.id).maybeSingle();

  return (
    <section className="mt-8 rounded-3xl bg-white p-8">
      <h1 className="text-3xl font-bold">Your account</h1>
      <p className="my-5 break-words">Signed in as {user.email}</p>
      <Link href="/chat" className="mb-4 mr-4 inline-block font-bold text-orange-800 underline">Ask Genie ✦</Link>
      <Link href="/order" className="mb-4 inline-block font-bold">Browse restaurants →</Link>
      {error ? <p role="alert">Could not load preferences. Please refresh.</p> : <ProfileForm profile={profile} />}
      <form action={signOut}>
        <button className="cursor-pointer rounded-xl bg-green-950 px-5 py-3 font-bold text-white">Sign out</button>
      </form>
    </section>
  );
}
