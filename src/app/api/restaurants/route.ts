import { catalogResponse } from "./handler";

export function GET(request: Request) {
  return catalogResponse(request);
}
