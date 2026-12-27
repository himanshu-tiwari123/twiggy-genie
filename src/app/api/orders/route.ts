import { checkout, orders, placeSchema } from "@/services/orders";
import { commerce } from "../commerce";

export function GET(request: Request) {
  return commerce(request, id => orders(id));
}

export function POST(request: Request) {
  return commerce(request, async id => checkout(id, {
    action: "place", ...placeSchema.parse(await request.json()),
  }));
}
