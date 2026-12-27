import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createGenieServer } from "../mcp/server.ts";
import type { Customer } from "../services/catalog.ts";
import { approvesPreview, modelTools } from "./approval.ts";
import { placementOutput, previewOutput } from "../mcp/schemas.ts";

// Both ends live in the same Next.js process. Use the same MCP server as /mcp.
export async function openSession(profile: Customer & { id: string }) {
  const server = createGenieServer(profile);
  const client = new Client({ name: "twiggy-web", version: "1.0.0" });
  const [agentSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(agentSide);

  async function invoke(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) {
      const message = Array.isArray(result.content) && result.content[0]?.text;
      return { error: typeof message === "string" ? message : "Could not complete the request." };
    }
    return result.structuredContent;
  }

  return {
    async run(name: typeof modelTools[number], args: Record<string, unknown>) {
      if (!modelTools.includes(name)) throw new Error("Unsupported tool");
      const output = await invoke(name, args);
      if (name !== "preview_order") return output;
      const preview = previewOutput.safeParse(output);
      return preview.success ? preview.data : output;
    },
    async approve(text: string, confirmation_id: string) {
      if (!approvesPreview(text, confirmation_id)) throw new Error("Explicit confirmation required");
      const output = await invoke("place_order", { confirmation_id, confirmed: true });
      const order = placementOutput.safeParse(output);
      if (!order.success) throw new Error("Review your cart again before confirming.");
      return order.data;
    },
    async close() {
      await Promise.allSettled([client.close(), server.close()]);
    },
  };
}
