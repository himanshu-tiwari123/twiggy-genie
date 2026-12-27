"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { authClient } from "@/lib/supabase/server";
import { callbackUrl, googleEnabled } from "@/lib/supabase/config";
import { passwordAuth } from "@/lib/supabase/password";

export async function authenticate(_: string, form: FormData) {
  const client = await authClient(true);
  if (!client) return "Sign-in is not configured yet.";
  const message = await passwordAuth(client.auth, form, callbackUrl());
  if (message) return message;
  redirect("/account");
}

export async function emailLink(_: string, form: FormData) {
  const email = z.string().trim().email().max(254).safeParse(form.get("email"));
  if (!email.success) return "Enter a valid email address.";
  const client = await authClient(true);
  if (!client) return "Sign-in is not configured yet.";
  const { error } = await client.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: callbackUrl(), shouldCreateUser: true },
  });
  if (error?.status === 429) return "Too many requests. Wait before requesting another link.";
  if (error) return "We couldn't send a link. Try again later or use your password.";
  return "Check your inbox. Open the latest link in this browser to continue.";
}

export async function googleLogin() {
  const client = await authClient(true);
  if (!client || !(await googleEnabled())) redirect("/login?error=google");
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl() },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOut() {
  const client = await authClient(true);
  if (!client) redirect("/login");
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Unable to sign out. Please try again.");
  redirect("/login");
}
