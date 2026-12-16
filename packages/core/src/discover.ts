import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { Prompt, Resource, Tool } from "@modelcontextprotocol/sdk/types.js";
import { RecordingTransport } from "./transport.js";
import type { ServerSnapshot } from "./types.js";

export interface DiscoverOptions {
  /** Timeout for each individual request, in milliseconds. */
  requestTimeoutMs?: number;
  /** Time limit for the whole discovery, so a slow server cannot outlive its host (e.g. a Lambda). */
  deadlineMs?: number;
  /** Upper bound on paginated list requests, to protect against servers that never stop paging. */
  maxPages?: number;
  /** Upper bound on items kept per list, to bound memory use. */
  maxItems?: number;
  /** Aborts discovery early, e.g. a deadline shared across several attempts. */
  signal?: AbortSignal;
}

const CLIENT_INFO = { name: "mcpscore", version: "0.1.0" };

/**
 * Connects to a server and collects its metadata. Never calls tools, reads resources
 * or fetches prompts, because those can have side effects on the scanned server.
 */
export async function discover(transport: Transport, options: DiscoverOptions = {}): Promise<ServerSnapshot> {
  const timeout = options.requestTimeoutMs ?? 15_000;
  const maxPages = options.maxPages ?? 20;
  const maxItems = options.maxItems ?? 1_000;
  const deadline = AbortSignal.timeout(options.deadlineMs ?? 60_000);
  const signal = options.signal ? AbortSignal.any([deadline, options.signal]) : deadline;
  const request = { timeout, signal };
  const limits = { maxPages, maxItems };
  const recording = new RecordingTransport(transport);
  const client = new Client(CLIENT_INFO, { capabilities: {} });

  try {
    const connectStart = performance.now();
    await client.connect(recording, request);
    const connectMs = Math.round(performance.now() - connectStart);
    const capabilities = client.getServerCapabilities() ?? null;

    let tools: Tool[] = [];
    let listToolsMs: number | null = null;
    if (capabilities?.tools) {
      const start = performance.now();
      tools = await paginate(limits, (cursor) =>
        client.listTools({ cursor }, request).then((r) => ({ items: r.tools, nextCursor: r.nextCursor })),
      );
      listToolsMs = Math.round(performance.now() - start);
    }

    // Tools are essential, so a failure above fails the scan. Resources and prompts are optional:
    // a failure is recorded and reported as a finding instead.
    const listErrors: ServerSnapshot["listErrors"] = {};
    const resources: Resource[] = capabilities?.resources
      ? await paginate(limits, (cursor) =>
          client.listResources({ cursor }, request).then((r) => ({ items: r.resources, nextCursor: r.nextCursor })),
        ).catch((error: unknown) => {
          if (signal.aborted) throw error;
          listErrors.resources = errorMessage(error);
          return [];
        })
      : [];

    const prompts: Prompt[] = capabilities?.prompts
      ? await paginate(limits, (cursor) =>
          client.listPrompts({ cursor }, request).then((r) => ({ items: r.prompts, nextCursor: r.nextCursor })),
        ).catch((error: unknown) => {
          if (signal.aborted) throw error;
          listErrors.prompts = errorMessage(error);
          return [];
        })
      : [];

    return {
      serverInfo: client.getServerVersion() ?? null,
      protocolVersion: recording.negotiatedProtocolVersion,
      capabilities,
      instructions: client.getInstructions() ?? null,
      tools,
      resources,
      prompts,
      listErrors,
      timings: { connectMs, listToolsMs },
    };
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function paginate<T>(
  limits: { maxPages: number; maxItems: number },
  fetchPage: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor?: string }>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < limits.maxPages && items.length < limits.maxItems; page++) {
    const result = await fetchPage(cursor);
    items.push(...result.items);
    if (!result.nextCursor || result.nextCursor === cursor) break;
    cursor = result.nextCursor;
  }
  return items.slice(0, limits.maxItems);
}

function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 300);
}
