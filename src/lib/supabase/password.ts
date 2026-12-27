import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const credentials = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
  mode: z.enum(["login", "signup"]),
});

export async function passwordAuth(auth: SupabaseClient["auth"], form: FormData, callback: string) {
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return "Enter a valid email and password.";
  const { email, password, mode } = input.data;
  if (mode === "signup" && password.length < 8) return "Use at least 8 characters.";

  const { data, error } = mode === "signup"
    ? await auth.signUp({ email, password, options: { emailRedirectTo: callback } })
    : await auth.signInWithPassword({ email, password });

  if (error?.status === 429) return "Too many attempts. Please try again later.";
  if (error?.code === "email_not_confirmed") return "Confirm your email before signing in.";
  if (error?.code === "weak_password") return "Try a stronger password.";
  if (error) return mode === "signup"
    ? "Could not create your account. Try again or sign in."
    : "Could not sign in. Check your email and password.";
  if (!data.session) return "Check your inbox and click the confirmation link. If you’re asked to sign in, use the email and password you just entered.";
  return null;
}
