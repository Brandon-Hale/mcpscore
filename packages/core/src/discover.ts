import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { Prompt, Resource, Tool } from "@modelcontextprotocol/sdk/types.js";
import { RecordingTransport } from "./transport.js";
import type { ServerSnapshot } from "./types.js";

export interface DiscoverOptions {
  /** Timeout for each individual request, in milliseconds. */
  requestTimeoutMs?: number;
  /** Upper bound on paginated list requests, to protect against servers that never stop paging. */
  maxPages?: number;
}

const CLIENT_INFO = { name: "mcpscore", version: "0.1.0" };

/**
 * Connects to a server and collects its metadata. Never calls tools, reads resources
 * or fetches prompts, because those can have side effects on the scanned server.
 */
export async function discover(transport: Transport, options: DiscoverOptions = {}): Promise<ServerSnapshot> {
  const timeout = options.requestTimeoutMs ?? 15_000;
  const maxPages = options.maxPages ?? 20;
  const recording = new RecordingTransport(transport);
  const client = new Client(CLIENT_INFO, { capabilities: {} });

  try {
    const connectStart = performance.now();
    await client.connect(recording, { timeout });
    const connectMs = Math.round(performance.now() - connectStart);
    const capabilities = client.getServerCapabilities() ?? null;

    let tools: Tool[] = [];
    let listToolsMs: number | null = null;
    if (capabilities?.tools) {
      const start = performance.now();
      tools = await paginate(maxPages, (cursor) =>
        client.listTools({ cursor }, { timeout }).then((r) => ({ items: r.tools, nextCursor: r.nextCursor })),
      );
      listToolsMs = Math.round(performance.now() - start);
    }

    const resources: Resource[] = capabilities?.resources
      ? await paginate(maxPages, (cursor) =>
          client.listResources({ cursor }, { timeout }).then((r) => ({ items: r.resources, nextCursor: r.nextCursor })),
        )
      : [];

    const prompts: Prompt[] = capabilities?.prompts
      ? await paginate(maxPages, (cursor) =>
          client.listPrompts({ cursor }, { timeout }).then((r) => ({ items: r.prompts, nextCursor: r.nextCursor })),
        )
      : [];

    return {
      serverInfo: client.getServerVersion() ?? null,
      protocolVersion: recording.negotiatedProtocolVersion,
      capabilities,
      instructions: client.getInstructions() ?? null,
      tools,
      resources,
      prompts,
      timings: { connectMs, listToolsMs },
    };
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function paginate<T>(
  maxPages: number,
  fetchPage: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor?: string }>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const result = await fetchPage(cursor);
    items.push(...result.items);
    if (!result.nextCursor || result.nextCursor === cursor) break;
    cursor = result.nextCursor;
  }
  return items;
}
