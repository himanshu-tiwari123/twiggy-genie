import { catalogResponse } from "../../handler";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return catalogResponse(request, (await context.params).id);
}
