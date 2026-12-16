import { z } from "zod";

/**
 * Client for the official MCP Registry (registry.modelcontextprotocol.io). Parsing is lenient
 * because the registry's schema evolves; unknown fields are ignored and bad entries skipped.
 */

const DEFAULT_REGISTRY_URL = "https://registry.modelcontextprotocol.io";
const SCANNABLE_TRANSPORTS = new Set(["streamable-http", "sse"]);

const remoteSchema = z.object({
  type: z.string(),
  url: z.string(),
  headers: z.array(z.object({ isRequired: z.boolean().optional() }).loose()).optional(),
});

const entrySchema = z.object({
  server: z.object({
    name: z.string(),
    title: z.string().optional(),
    description: z.string().optional(),
    version: z.string().optional(),
    websiteUrl: z.string().optional(),
    icons: z.array(z.object({ src: z.string() }).loose()).optional(),
    remotes: z.array(z.unknown()).optional(),
  }).loose(),
  _meta: z.record(z.string(), z.unknown()).optional(),
});

const responseSchema = z.object({ servers: z.array(z.unknown()) });

const officialMetaSchema = z.object({ status: z.string().optional(), isLatest: z.boolean().optional() }).loose();

export interface RegistryRemote {
  type: string;
  url: string;
  /** The listing says a header (usually an API key) is required. */
  requiresAuth: boolean;
  /** mcpscore can scan it: a supported transport at a concrete https URL. */
  scannable: boolean;
}

export interface RegistryServer {
  name: string;
  title: string | null;
  description: string | null;
  version: string | null;
  websiteUrl: string | null;
  iconUrl: string | null;
  remotes: RegistryRemote[];
}

export interface SearchOptions {
  baseUrl?: string;
  limit?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export async function searchRegistry(query: string, options: SearchOptions = {}): Promise<RegistryServer[]> {
  const url = new URL("/v0/servers", options.baseUrl ?? DEFAULT_REGISTRY_URL);
  url.searchParams.set("search", query);
  url.searchParams.set("version", "latest");
  url.searchParams.set("limit", String(options.limit ?? 30));

  const response = await (options.fetchImpl ?? fetch)(url, { signal: options.signal, headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Registry responded with HTTP ${response.status}`);
  return parseRegistryResponse(await response.json());
}

/** Exported for tests. */
export function parseRegistryResponse(body: unknown): RegistryServer[] {
  const { servers } = responseSchema.parse(body);
  const seen = new Set<string>();
  const results: RegistryServer[] = [];

  for (const raw of servers) {
    const parsed = entrySchema.safeParse(raw);
    if (!parsed.success) continue;
    const { server, _meta } = parsed.data;

    const official = officialMetaSchema.safeParse(_meta?.["io.modelcontextprotocol.registry/official"] ?? {});
    if (official.success && ((official.data.status && official.data.status !== "active") || official.data.isLatest === false)) continue;
    if (seen.has(server.name)) continue;

    const remotes = (server.remotes ?? []).flatMap((r) => {
      const remote = remoteSchema.safeParse(r);
      if (!remote.success) return [];
      const { type, url, headers } = remote.data;
      return [{
        type,
        url,
        requiresAuth: (headers ?? []).some((h) => h.isRequired === true),
        scannable: SCANNABLE_TRANSPORTS.has(type) && url.startsWith("https://") && !url.includes("{"),
      }];
    });
    // Package-only servers run on the user's machine; there is nothing remote to scan.
    if (remotes.length === 0) continue;

    seen.add(server.name);
    results.push({
      name: server.name,
      title: server.title ?? null,
      description: server.description ?? null,
      version: server.version ?? null,
      websiteUrl: server.websiteUrl?.startsWith("https://") ? server.websiteUrl : null,
      iconUrl: server.icons?.find((i) => i.src.startsWith("https://"))?.src ?? null,
      remotes,
    });
  }
  return results;
}
