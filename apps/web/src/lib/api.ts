import { z } from "zod";

/**
 * Typed client for the mcpscore HTTP API (see docs/api.md). This is the website's only
 * connection to the backend; responses are validated so a contract change fails loudly.
 */

const grade = z.enum(["A", "B", "C", "D", "F"]);
const category = z.enum(["security", "quality", "compliance", "performance"]);
const severity = z.enum(["error", "warn", "info"]);

const findingSchema = z.object({
  ruleId: z.string(),
  category,
  severity,
  message: z.string(),
  target: z.string().optional(),
});

const toolSchema = z.object({
  name: z.string(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  parameterCount: z.number(),
  readOnly: z.boolean().nullable(),
  destructive: z.boolean().nullable(),
});

const aiReviewSchema = z.object({
  status: z.enum(["completed", "skipped", "unavailable"]),
  model: z.string().nullable(),
  summary: z.string().nullable(),
  reason: z.string().nullable(),
  findings: z.array(findingSchema),
});

const reportSchema = z.object({
  scoringVersion: z.string(),
  target: z.string(),
  transport: z.enum(["streamable-http", "sse", "stdio"]),
  scannedAt: z.string(),
  durationMs: z.number(),
  server: z.object({
    name: z.string().nullable(),
    version: z.string().nullable(),
    protocolVersion: z.string().nullable(),
    toolCount: z.number(),
    resourceCount: z.number(),
    promptCount: z.number(),
  }),
  score: z.object({
    overall: z.number(),
    grade,
    categories: z.record(category, z.number()),
  }),
  tools: z.array(toolSchema),
  findings: z.array(findingSchema),
  aiReview: aiReviewSchema.optional(),
});

const scanSchema = z.object({
  scanId: z.string(),
  serverId: z.string(),
  url: z.string(),
  status: z.enum(["queued", "running", "done", "failed"]),
  createdAt: z.string(),
  updatedAt: z.string(),
  score: z.number().optional(),
  grade: grade.optional(),
  error: z.string().optional(),
  errorCode: z.string().optional(),
  report: reportSchema.optional(),
});

const submitResponseSchema = z.object({
  scanId: z.string(),
  serverId: z.string(),
  status: z.string(),
  reused: z.boolean(),
});

const serverSchema = z.object({
  serverId: z.string(),
  url: z.string(),
  name: z.string().nullable(),
  latestScanId: z.string(),
  latestScore: z.number(),
  latestGrade: grade,
  toolCount: z.number().optional(),
  updatedAt: z.string(),
});

const leaderboardSchema = z.object({
  servers: z.array(serverSchema.extend({ rank: z.number() })),
  nextCursor: z.string().nullable(),
});

const ruleSchema = z.object({
  id: z.string(),
  title: z.string(),
  category,
  severity,
  kind: z.enum(["static", "dynamic", "ai"]),
  description: z.string(),
  rationale: z.string(),
  remediation: z.string(),
});

const registryServerSchema = z.object({
  name: z.string(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  version: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  iconUrl: z.string().nullable(),
  remotes: z.array(z.object({ type: z.string(), url: z.string(), requiresAuth: z.boolean(), scannable: z.boolean() })),
});

const searchResponseSchema = z.object({ query: z.string(), results: z.array(registryServerSchema) });

const rulesResponseSchema = z.object({ scoringVersion: z.string(), rules: z.array(ruleSchema) });
const errorSchema = z.object({ error: z.string() });

export type Scan = z.infer<typeof scanSchema>;
export type Report = z.infer<typeof reportSchema>;
export type Finding = z.infer<typeof findingSchema>;
export type ToolSummary = z.infer<typeof toolSchema>;
export type ServerSummary = z.infer<typeof serverSchema>;
export type RuleInfo = z.infer<typeof ruleSchema>;
export type RegistryServer = z.infer<typeof registryServerSchema>;
export type AiReview = z.infer<typeof aiReviewSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardSchema>["servers"][number];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function apiBase(): string {
  const base = process.env.NEXT_PUBLIC_API_URL;
  if (!base) throw new Error("NEXT_PUBLIC_API_URL is not set. Copy apps/web/.env.example to .env.local.");
  return base.replace(/\/$/, "");
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit & { next?: { revalidate?: number } }): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: { accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(body);
    throw new ApiError(response.status, parsed.success ? parsed.data.error : `Request failed (${response.status}).`);
  }
  return schema.parse(body);
}

/** Returns null when the resource does not exist, so pages can show a 404. */
async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

export const api = {
  submitScan: (url: string) => request("/scans", submitResponseSchema, { method: "POST", body: JSON.stringify({ url }) }),
  getScan: (scanId: string) => orNull(request(`/scans/${encodeURIComponent(scanId)}`, scanSchema, { cache: "no-store" })),
  getServer: (serverId: string) =>
    orNull(request(`/servers/${encodeURIComponent(serverId)}`, serverSchema, { next: { revalidate: 300 } })),
  getRules: () => request("/rules", rulesResponseSchema, { next: { revalidate: 3600 } }),
  getLeaderboard: (cursor?: string) =>
    request(`/leaderboard?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, leaderboardSchema, { next: { revalidate: 60 } }),
  search: (query: string, signal?: AbortSignal) => request(`/search?q=${encodeURIComponent(query)}`, searchResponseSchema, { signal }),
};

/** Public URL of this site, used in badge snippets and share links. */
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  // Vercel sets this automatically, so production links work even if the variable is forgotten.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = configured ?? (vercel ? `https://${vercel}` : "http://localhost:3000");
  return url.replace(/\/$/, "");
}
