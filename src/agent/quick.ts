import type { Customer } from "../services/catalog.ts";
import { matchesDish } from "../services/catalog.ts";
import { menuOutput, searchOutput } from "../mcp/schemas.ts";

const quantities: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

// Only match standalone reads. Mixed requests like "show my cart and add one" need the agent.
export function asksForCart(text: string) {
  const request = text.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/\s+/g, " ")
    .replace(/^(?:can|could|would) you /, "").replace(/^please /, "").replace(/ please$/, "");
  return /^(?:(?:show(?: me)?|view|check|display|open|read|what(?:'s| is)(?: currently)? in|what do i have in|how much is) )?(?:(?:my|the) )?(?:current )?(?:carts?|basket)(?: total| summary| contents)?(?: now| again)?$/.test(request)
    || /^(?:mera |meri )?cart (?:dikhao|mein kya hai|me kya hai)$/.test(request);
}
const cuisines = ["south indian", "north indian", "street food", "chinese", "desserts", "healthy", "seafood", "biryani"];

// Explain obvious conflicts before search hides the dish. The cart still validates every item.
export function dietConflict(text: string, profile: Customer) {
  const words = text.toLowerCase().trim();
  if (/\b(no|not|never|without|avoid|instead|or|mock|vegan|plant-based|free|alternative)\b|n't\b/.test(words)) return;
  const request = words.match(/(?:^|[,.] |and )(?:please )?(?:order|add|get me|give me|bring me|i want) (?:(?:a|an|one|two|\d+|spicy|hyderabadi) )*(chicken|mutton|fish|prawns?|shrimp|eggs?)\b/);
  if (!request) return;
  const egg = request[1].startsWith("egg");
  if (egg && profile.allergens.includes("egg")) return "You’ve marked egg as an allergen. Would you like an egg-free option?";
  if (profile.diet === "nonveg" || (egg && profile.diet === "eggetarian")) return;
  const diet = profile.diet === "jain" ? "Jain" : profile.diet === "veg" ? "vegetarian" : "eggetarian";
  return "Your " + diet + " diet excludes " + request[1] + ". Would you like me to find an alternative?";
}

export function clarify(text: string, count: number) {
  if (/^(?:please )?(?:make (?:it|that)|change (?:it|that) to|i want) (?:\d+|one|two|three|four|five)(?: please)?[.!]?$/i.test(text) && count !== 1)
    return count ? "Which cart item should I change?" : "Which dish would you like to order?";
  if (/^(?:i want |get me |give me )?(?:something|anything)(?: nice| good| tasty| delicious)?[.!]?$/i.test(text))
    return "What kind of food are you in the mood for?";
}

// Only interpret a simple standalone request. Leave unfamiliar modifiers to Gemini.
export function parseRequest(text: string, profile: Customer) {
  let words = text.toLowerCase().replace(/[,.!?]/g, " ").replace(/\s+/g, " ").trim();
  if (/\d[,.]\d/.test(text)) return;
  const price = words.match(/\b(under|below|up to|within) ₹?\s*(\d{1,6})(?: rupees)?\b/);
  let limit = profile.budget;
  if (price) {
    limit = Math.min(limit, Number(price[2]) - (["under","below"].includes(price[1]) ? 1 : 0));
    if (limit <= 0) return;
    words = words.replace(price[0], "").trim();
  }
  for (const allergen of profile.allergens) {
    const name = allergen.replace("_", " ");
    const exclusion = new RegExp("\\b(?:(?:i am allergic to|without|no) " + name + "s?|" + name + "[- ]free)\\b", "g");
    words = words.replace(exclusion, "");
  }
  words = words.replace(/\s+/g, " ").trim().replace(/ please$/, "");
  if (/\b(without|no|except|avoid|allergic|free|not|swap|remove|replace|or|instead|and|from|with|cancel|change|update|don|never|exclude|less|extra|skip)\b/.test(words)) return;
  const allergens = profile.allergens.find(a => {
    const ingredient = a === "shellfish" ? "prawn|shrimp|crab|shellfish" : a.replace("_", " ");
    return new RegExp("\\b(?:" + ingredient + ")s?\\b").test(words);
  });
  if (allergens) return { refusal: "I can’t add that because of your " + allergens.replace("_"," ") +
    " allergy. Would you like a different dish?" };

  const action = words.match(/^(order|add|get me|bring me|give me|i want|show me|find|suggest|recommend) /)?.[1];
  if (action) words = words.slice(action.length + 1);
  words = words.replace(/^an? /, "").replace(/ for (?:the |my )?(?:office|team|family|group)$/, "");
  const qty = words.match(/^(one|two|three|four|five|[1-9]\d?) | for (one|two|three|four|five|[1-9]\d?)$/);
  const amount = qty?.[1] ?? qty?.[2] ?? "one";
  const quantity = quantities[amount] ?? Number(amount);
  if (qty) words = words.replace(qty[0], "");
  const suggest = ["show me","find","suggest","recommend"].includes(action ?? "");
  const cuisine = cuisines.find(c => words === c || words === c + " food" || words + "s" === c);
  const meal = words.match(/^(light )?(jain|vegetarian|veg) (food|breakfast|lunch|dinner|meal)$/);
  if (meal?.[2] === "jain" && profile.diet !== "jain") return;
  const named = !meal && !cuisine && qty && !/\b(for|to|in|on|at|by|please|want)\b/.test(words)
    && /^[a-z]+(?: [a-z]+){0,3}$/.test(words);
  if (!meal && !cuisine && !named) return;
  const query = named ? words.replace(/(biryani|dosa|roll|salad|thali|paratha)s$/, "$1") : undefined;
  const filters = { max_price: Math.floor(limit / quantity), ...(query && {q: query}),
    ...(cuisine && {cuisine}), ...(meal && {veg:true}) };
  return { filters, quantity, limit, light: !!meal?.[1], query,
    add: !suggest && (!!query || !!meal && !!action && action !== "i want") };
}

export async function quickMeal(text: string, profile: Customer,
  run: (name: "search_restaurants" | "get_menu", args: Record<string, unknown>) => Promise<unknown>) {
  const restaurant = text.match(/^(?:order|get me something|show me food) from ([\w '&-]{2,60})(?:,.*)?$/i)?.[1]?.trim();
  if (restaurant) {
    const places = searchOutput.parse(await run("search_restaurants", { q: restaurant }));
    if (!places.restaurants.length) return { text: "I couldn’t find an open " + restaurant +
      " matching your preferences in " + profile.city + ". Would you like another restaurant?" };
    return;
  }
  const plan = parseRequest(text, profile);
  if (!plan) return;
  if (plan.refusal) return { text: plan.refusal };
  if (!plan.filters || !plan.filters.max_price) return;
  const { filters, quantity, limit, light, query } = plan;
  const result = searchOutput.parse(await run("search_restaurants", filters));
  const place = light ? result.restaurants.find(r => r.cuisine === "Healthy") : result.restaurants[0];
  if (!place) {
    if (light) return;
    const avoid = profile.allergens.map(a => a.replace("_"," ")).join(", ");
    return { text: "I couldn’t find " + (query || filters.cuisine || "a matching meal") +
      " in " + profile.city + " within your ₹" + limit + " budget" +
      (avoid ? " excluding " + avoid : "") + ". Would you like another option instead?" };
  }
  const menu = menuOutput.parse(await run("get_menu", { ...filters, restaurant_id: place.id }));
  const dishes = menu.dishes.filter(d => (!query || matchesDish(d.name, query)) &&
    (!light || /salad|sprouts|khichdi/i.test(d.name))).sort((a,b) => b.rating - a.rating || a.price - b.price);
  if (!dishes.length) return;
  const first = dishes[0];
  if (plan.add) return { item: { dish_id: first.id, quantity }, text: first.name };
  const choices = dishes.slice(0,3).map(d => d.name + " — ₹" + d.price + " each · " + d.eta_minutes + " min");
  return { text: "From " + place.name + "\n" + choices.join("\n") + "\nWhich would you like?" };
}
