import { editSchema } from "@/services/cart";
import { checkout } from "@/services/orders";
import { commerce } from "../commerce";

export function GET(request: Request) {
  return commerce(request, id => checkout(id, { action: "view" }));
}

export function POST(request: Request) {
  return commerce(request, async id => checkout(id, editSchema.parse(await request.json())));
}
