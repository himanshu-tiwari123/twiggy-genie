import { z } from "zod";
import { stages } from "../services/lifecycle.ts";

export const searchInput = z.strictObject({
  q: z.string().trim().min(1).max(100).optional().describe("Restaurant, cuisine or dish name"),
  cuisine: z.string().trim().min(1).max(60).optional(),
  veg: z.boolean().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_price: z.number().positive().optional().describe("Maximum rupees per dish"),
  max_eta: z.number().positive().optional().describe("Maximum delivery time in minutes"),
  min_spice: z.number().int().min(0).max(5).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export const menuInput = searchInput.extend({ restaurant_id: z.string().regex(/^R\d{3}$/) });
const eta_basis = z.enum(["delivery_coordinates", "city_estimate"]);
export const searchOutput = z.object({
  eta_basis,
  restaurants: z.array(z.object({
    id: z.string(), name: z.string(), city: z.string(), cuisine: z.string(),
    rating: z.number(), matches: z.number(), from_price: z.number(), fastest_eta: z.number(),
  })),
});
export const menuOutput = z.object({
  restaurant_id: z.string(), eta_basis,
  dishes: z.array(z.object({
    id: z.string(), name: z.string(), price: z.number(), rating: z.number(),
    veg_type: z.enum(["veg", "egg", "nonveg"]), jain_friendly: z.boolean(),
    allergens: z.array(z.string()), spice_level: z.number(), eta_minutes: z.number(),
  })),
});

export const dishId = z.string().regex(/^D\d{4}$/);
export const usualOutput = z.object({
  dish: z.object({
    dish_id: dishId, name: z.string(), price: z.number(), restaurant: z.string(),
    restaurant_id: z.string(), times: z.number().int().positive(), allergens: z.array(z.string()),
  }).nullable(),
});
export type UsualDish = NonNullable<z.infer<typeof usualOutput>["dish"]>;
export const addInput = z.strictObject({ dish_id: dishId, quantity: z.number().int().min(1).max(99).default(1) });
export const updateInput = z.strictObject({ dish_id: dishId, quantity: z.number().int().min(0).max(99) });
export const cartOutput = z.object({
  restaurant_id: z.string().nullable(), restaurant: z.string().nullable(),
  city: z.string(), budget: z.number(), total: z.number(), blocked: z.string().nullable(),
  items: z.array(z.object({
    dish_id: z.string(), name: z.string(), price: z.number(), quantity: z.number(),
    subtotal: z.number(), allergens: z.array(z.string()),
  })),
});
export const previewOutput = cartOutput.extend({
  confirmation_id: z.uuid(), expires_at: z.string(), requires_second_confirmation: z.boolean(),
});
export const orderInput = z.strictObject({ order_id: z.uuid() });
export const orderOutput = z.object({
  order_id: z.uuid(), status: z.enum([...stages, "CANCELLED"]), placed_at: z.string(),
  receipt: cartOutput, can_cancel: z.boolean(),
});
export const placementOutput = z.object({
  status: z.enum(["PLACED", "AWAITING_SECOND_CONFIRMATION"]),
  order_id: z.uuid().optional(), placed_at: z.string().optional(),
  receipt: cartOutput.optional(), can_cancel: z.boolean().optional(),
  confirmation_id: z.uuid().optional(), expires_at: z.string().optional(),
  requires_second_confirmation: z.boolean().optional(), total: z.number().optional(),
});
