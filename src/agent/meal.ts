import { matchesDish } from "../services/catalog.ts";
import { menuOutput, searchOutput } from "../mcp/schemas.ts";

// Only handle simple lists here. Let Gemini interpret quantities, edits and constraints.
export function dishList(text: string) {
  const request = text.trim().toLowerCase().match(/^(?:please )?(?:give me|get me|bring me|i want|order|add) (.+)$/);
  if (!request || /\b(no|not|without|under|within|from|for|with|less|more|spicy|only|two|three|or|avoid|extra|to|instead|allergic)\b/.test(request[1])) return [];
  const names = request[1].replace(/[.!?]+$/, "").replace(/ please$/, "")
    .split(/\s*(?:,|&|\band\b|\baur\b)\s*/).map(s => s.replace(/^(one|a|an) /, ""));
  return names.length >= 2 && names.length <= 4 && names.every(n => /^[a-z]+( [a-z]+){0,3}$/.test(n)) ? names : [];
}

export async function checkMeal(names: string[], city: string,
  run: (name: "search_restaurants" | "get_menu", args: Record<string, unknown>) => Promise<unknown>) {
  const results = await Promise.all(names.map(async q => {
    const { restaurants } = searchOutput.parse(await run("search_restaurants", { q }));
    return { q, restaurants };
  }));
  const missing = results.filter(r => !r.restaurants.length).map(r => r.q);
  if (!missing.length) {
    const shared = results[0].restaurants.some(place =>
      results.every(r => r.restaurants.some(p => p.id === place.id)));
    if (shared) return;
    return "I found the dishes at different restaurants. Your cart can hold one restaurant at a time. Which dish should we start with?";
  }
  const message = "I couldn’t find " + missing.join(" or ") + " matching your preferences in " + city + ". ";
  const available = results.filter(r => r.restaurants.length);
  if (!available.length) return message + "Would you like similar options?";
  if (available.length > 1) return message + "Should I look for " + available.map(r => r.q).join(" and ") + " together?";
  const { q, restaurants } = available[0];
  const place = restaurants[0];
  const menu = menuOutput.parse(await run("get_menu", { restaurant_id: place.id, q }));
  const dish = menu.dishes.filter(d => matchesDish(d.name, q)).sort((a,b) => a.price - b.price)[0];
  if (!dish) return message + "Would you like alternatives?";
  const allergens = dish.allergens.length ? " (contains " + dish.allergens.join(", ").replaceAll("_", " ") + ")" : "";
  return message + "I found " + dish.name + allergens + " for ₹" + dish.price + " at " + place.name +
    ". Should I add just that to your cart?";
}
