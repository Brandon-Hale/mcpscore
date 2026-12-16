import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { error, json } from "../lib/http.js";
import { searchRegistry, type RegistryServer } from "../lib/registry.js";
import { searchQuerySchema } from "../lib/validate.js";

const REGISTRY_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX_ENTRIES = 200;

/** Per-container cache, so repeated searches within a few minutes do not hit the registry. */
const cache = new Map<string, { at: number; results: RegistryServer[] }>();

/** GET /search?q=...: find remote MCP servers in the official MCP Registry. */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const parsed = searchQuerySchema.safeParse(event.queryStringParameters?.q ?? "");
  if (!parsed.success) return error(400, "Search for 2 to 100 characters.");
  const query = parsed.data.toLowerCase();

  const cached = cache.get(query);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return json(200, { query, results: cached.results }, 300);

  let results: RegistryServer[];
  try {
    results = await searchRegistry(query, { baseUrl: process.env.REGISTRY_URL, signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS) });
  } catch (e) {
    console.warn(JSON.stringify({ msg: "registry search failed", error: String(e) }));
    return error(502, "Server search is unavailable right now. You can still paste a URL.");
  }

  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(query, { at: Date.now(), results });
  return json(200, { query, results }, 300);
}
