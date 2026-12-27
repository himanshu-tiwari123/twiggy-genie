"use client";

import { useActionState } from "react";
import { allergens, cities, diets, type Profile } from "@/lib/profile";
import { saveProfile } from "./actions";

const labels = { veg: "Vegetarian", nonveg: "Non-vegetarian", jain: "Jain", eggetarian: "Eggetarian" };
const field = "mt-1 block w-full rounded-xl border border-green-900/25 p-3";

export function ProfileForm({ profile }: { profile: Profile | null }) {
  const [message, action, pending] = useActionState(saveProfile, "");
  return (
    <form action={action} className="mb-6 grid gap-4 border-y border-green-900/10 py-6">
      <label>City
        <select className={field} name="city" required defaultValue={profile?.city ?? ""}>
          <option disabled value="">Select city</option>
          {cities.map(city => <option key={city}>{city}</option>)}
        </select>
      </label>
      <label>Delivery address
        <input className={field} name="address" autoComplete="street-address" required
          maxLength={250} defaultValue={profile?.address} />
      </label>
      <label>Diet
        <select className={field} name="diet" required defaultValue={profile?.diet ?? ""}>
          <option disabled value="">Select diet</option>
          {diets.map(diet => <option key={diet} value={diet}>{labels[diet]}</option>)}
        </select>
      </label>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-2 font-bold">Allergens to avoid</legend>
        {allergens.map(item => <label className="capitalize" key={item}>
          <input type="checkbox" name="allergens" value={item}
            defaultChecked={profile?.allergens.includes(item)} /> {item.replace("_", " ")}
        </label>)}
      </fieldset>
      <label>Budget per order (₹)
        <input className={field} type="number" name="budget" required min="1" max="1000000"
          defaultValue={profile?.budget ?? 500} />
      </label>
      <button disabled={pending} className="cursor-pointer rounded-xl bg-green-950 p-3 font-bold text-white">
        {pending ? "Saving…" : "Save preferences"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
