"use server";

import { redirect } from "next/navigation";
import { profileSchema } from "@/lib/profile";
import { authClient } from "@/lib/supabase/server";

export async function saveProfile(_: string, form: FormData) {
  const client = await authClient(true);
  if (!client) redirect("/login");
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");

  const profile = profileSchema.safeParse({
    ...Object.fromEntries(form),
    budget: Number(form.get("budget")),
    allergens: form.getAll("allergens"),
  });
  if (!profile.success) return "Check your address, city, diet and order budget.";
  const { error } = await client.from("profiles").upsert(
    { user_id: user.id, ...profile.data }, { onConflict: "user_id" }
  );
  return error ? "Could not save. Try again." : "Preferences saved.";
}
