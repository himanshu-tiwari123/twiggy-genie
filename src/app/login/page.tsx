import { Brand } from "../brand";
import { Suspense } from "react";
import { authConfig, googleEnabled } from "@/lib/supabase/config";
import { googleLogin } from "./actions";
import { LoginForm } from "./login-form";

type Props = { searchParams: Promise<{ error?: string }> };

async function LoginNotice({ searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-5 rounded-lg bg-orange-50 p-3 text-sm text-orange-900">
      {error === "google" ? "Google sign-in is unavailable. Try email instead." : <>
        <strong className="block mb-1">
          {error === "browser" ? "This browser doesn’t have the original sign-in cookie."
            : error === "expired" ? "The link expired or was already used."
            : "Automatic sign-in didn’t finish."}
        </strong>
        If you set a password, sign in below with your email and password.
        For passwordless access, request a fresh link and open it in the same browser profile.
      </>}
    </p>
  );
}

async function GoogleButton() {
  if (!(await googleEnabled())) return null;
  return (
    <form action={googleLogin} className="mt-3">
      <button className="w-full cursor-pointer rounded-xl border border-green-900/25 py-3 font-bold hover:bg-green-50">
        Continue with Google
      </button>
    </form>
  );
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <main className="auth-page">
      <div className="feast auth-art"><Brand/><p>Something <em>delicious</em><br/>is waiting.</p></div>
      <section className="mt-8 rounded-3xl border border-green-900/10 bg-white p-7 shadow-sm">
        {authConfig() ? <>
          <Suspense fallback={null}><LoginNotice searchParams={searchParams} /></Suspense>
          <LoginForm />
          <Suspense fallback={null}><GoogleButton /></Suspense>
        </> : (
          <p>Sign-in needs the Supabase project URL and publishable key in .env.local.</p>
        )}
      </section>
    </main>
  );
}
