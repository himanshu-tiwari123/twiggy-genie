"use client";

import { useActionState, useState } from "react";
import { authenticate, emailLink } from "./actions";

export function LoginForm() {
  const [signup, setSignup] = useState(false);
  const [link, setLink] = useState(false);
  return (
    <>
      <Credentials key={link ? "link" : String(signup)} signup={signup} link={link} />
      <button type="button" className="mt-3 w-full cursor-pointer rounded-xl border border-green-900/25 py-3 font-bold hover:bg-green-50"
        onClick={() => setLink(!link)}>
        {link ? "Use a password instead" : "Continue with an email link"}
      </button>
      {!link && <button type="button" className="mt-6 cursor-pointer text-sm font-semibold text-orange-800 underline"
        onClick={() => setSignup(!signup)}>
        {signup ? "Already registered? Sign in" : "New here? Create an account"}
      </button>}
    </>
  );
}

function Credentials({ signup, link }: { signup: boolean; link: boolean }) {
  const [message, action, pending] = useActionState(link ? emailLink : authenticate, "");
  const title = link ? "Email me a link" : signup ? "Create account" : "Sign in";
  const input = "mt-2 block w-full rounded-xl border border-green-900/30 px-4 py-3 font-normal";
  return (
    <form action={action} className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {link && <p className="text-sm">Sign in without a password. If you’re new, opening the link creates your account.</p>}
      <input type="hidden" name="mode" value={signup ? "signup" : "login"} />
      <label className="block font-semibold">Email
        <input className={input} name="email" type="email" autoComplete="email" required />
      </label>
      {!link && <label className="block font-semibold">Password
        <input className={input} name="password" type="password" required
          minLength={signup ? 8 : 1} maxLength={256}
          autoComplete={signup ? "new-password" : "current-password"} />
        {signup && <span className="text-sm font-normal">At least 8 characters</span>}
      </label>}
      {message && <p role="status" className="text-sm font-medium">{message}</p>}
      <button disabled={pending} className="w-full cursor-pointer rounded-xl bg-green-950 py-3 font-bold text-white disabled:opacity-60">
        {pending ? "Please wait…" : title}
      </button>
    </form>
  );
}
