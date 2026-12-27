import type { Profile } from "../lib/profile.ts";

type Food = { veg_type: string; jain_friendly: boolean; allergens: string[] };

export function allowedDish(profile: Pick<Profile, "diet" | "allergens">, dish: Food) {
  if (profile.allergens.some(a => dish.allergens.includes(a))) return false;
  if (dish.veg_type === "egg" && profile.allergens.includes("egg")) return false;
  switch (profile.diet) {
    case "jain": return dish.veg_type === "veg" && dish.jain_friendly;
    case "veg": return dish.veg_type === "veg";
    case "eggetarian": return ["veg", "egg"].includes(dish.veg_type);
    case "nonveg": return ["veg", "egg", "nonveg"].includes(dish.veg_type);
  }
}
