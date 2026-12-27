import { z } from "zod";
import { orders } from "@/services/orders";
import { commerce } from "../../commerce";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return commerce(request, async id => orders(id, z.uuid().parse((await context.params).id)));
}

export async function DELETE(request: Request, context: Context) {
  return commerce(request, async id => orders(id, z.uuid().parse((await context.params).id), true));
}
