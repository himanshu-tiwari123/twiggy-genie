export type Restaurant = { id: string; name: string; rating: number; cuisine: string; fastest_eta: number; from_price: number };
export type Dish = { id: string; name: string; price: number; eta_minutes: number };
export type Cart = {
  restaurant: string | null; total: number; budget: number; city: string; blocked: string | null;
  items: { dish_id: string; name: string; subtotal: number; quantity: number }[];
};
export type Preview = Cart & { confirmation_id: string; address: string; status?: "AWAITING_SECOND_CONFIRMATION" };
export type Order = { order_id: string; receipt: Cart; status: string; can_cancel: boolean };

export async function api<T>(path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
  const response = await fetch("/api/" + path, {
    method, headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body), cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(typeof result?.error === "string" ? result.error : "Unable to load this request. Please retry.");
  }
  return result;
}
