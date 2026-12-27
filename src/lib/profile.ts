import { z } from "zod";

export const cities = ["Bengaluru", "Delhi", "Mumbai", "Hyderabad", "Pune", "Chennai"] as const;
export const diets = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const allergens = ["peanut", "tree_nut", "dairy", "egg", "gluten", "shellfish", "soy"] as const;

export const profileSchema = z.object({
  diet: z.enum(diets),
  city: z.enum(cities),
  allergens: z.array(z.enum(allergens)).max(allergens.length),
  budget: z.number().int().positive().max(1000000),
  address: z.string().trim().min(1).max(250),
});

export const evalSchema = profileSchema.omit({ address: true }).extend({
  budget: profileSchema.shape.budget.default(500),
  allergens: profileSchema.shape.allergens.default([]),
}).strict();

export type Profile = z.infer<typeof profileSchema>;
