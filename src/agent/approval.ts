import { z } from "zod";

const approval = /^(?:yes|yes please|yes confirm|confirm|confirm order|place order|haan|han|हाँ|हां)[.!]?$/i;

export function approvesPreview(text: string, confirmationId?: string) {
  return z.uuid().safeParse(confirmationId).success && approval.test(text.trim());
}

export const modelTools = [
  "search_restaurants", "get_menu", "view_cart", "add_to_cart", "update_cart",
  "preview_order", "track_order", "get_usual",
] as const;
