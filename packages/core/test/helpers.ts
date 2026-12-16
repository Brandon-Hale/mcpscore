import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ListToolsRequestSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";
import type { ServerSnapshot } from "../src/types.js";

export function snapshot(overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  return {
    serverInfo: { name: "test", version: "1.0.0" },
    protocolVersion: null,
    capabilities: { tools: {} },
    instructions: null,
    tools: [],
    resources: [],
    prompts: [],
    listErrors: {},
    timings: { connectMs: 10, listToolsMs: 5 },
    ...overrides,
  };
}

export function tool(overrides: Partial<Tool> & { name: string }): Tool {
  return {
    description: "Returns the current weather forecast for a given city.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    ...overrides,
  };
}

/** Starts an in-memory MCP server that serves the given raw tool definitions. */
export async function serveTools(
  tools: Tool[],
  options: { declareResources?: boolean; delayMs?: number } = {},
): Promise<InMemoryTransport> {
  // Declaring resources without a handler makes resources/list fail, like a half-implemented server.
  const capabilities = options.declareResources ? { tools: {}, resources: {} } : { tools: {} };
  const server = new Server({ name: "fixture", version: "0.0.1" }, { capabilities });
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    return { tools };
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  return clientTransport;
}
