import { checkout } from "@/services/orders";
import { commerce } from "../../commerce";

export function POST(request: Request) {
  return commerce(request, id => checkout(id, { action: "preview" }));
}
