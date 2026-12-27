import { authClient } from "@/lib/supabase/server";
import { evalIdentity } from "@/services/eval-token";
import { filters } from "@/services/catalog";
import { getRestaurants } from "@/services/restaurants";

export async function customer(request: Request) {
  const header = request.headers.get("authorization");
  if (header !== null) return evalIdentity(header);

  const client = await authClient(true);
  if (!client) return null;
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client.from("profiles")
    .select("id, diet, allergens, city, budget").eq("user_id", user.id).maybeSingle();
  if (error) throw new Error("Profile lookup failed");
  return data ?? "incomplete";
}

export async function catalogResponse(request: Request, id?: string) {
  const profile = await customer(request);
  if (!profile) return Response.json({ error: "Sign in or supply a valid token" }, { status: 401 });
  if (profile === "incomplete") return Response.json({ error: "Save preferences first" }, { status: 409 });
  const input = filters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return Response.json({ error: input.error.issues }, { status: 400 });

  const result = await getRestaurants(profile, input.data, id);
  if (!result) return Response.json({ error: "Unknown restaurant" }, { status: 404 });
  if ("closed" in result) return Response.json({ error: "Restaurant closed" }, { status: 409 });
  const headers = { "Cache-Control": "private, no-store" };
  if (id) return Response.json({ eta_basis: result.eta_basis, dishes: result.restaurants[0]?.dishes ?? [] }, { headers });

  const restaurants = result.restaurants.map(({ dishes, ...place }) => ({
    ...place, matches: dishes.length, from_price: Math.min(...dishes.map(d => d.price)),
    fastest_eta: Math.min(...dishes.map(d => d.eta_minutes)),
  }));
  return Response.json({ eta_basis: result.eta_basis, restaurants }, { headers });
}
