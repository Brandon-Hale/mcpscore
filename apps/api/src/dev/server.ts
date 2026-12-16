/**
 * Local stand-in for the AWS API, for developing the website without an AWS account.
 * Implements the same HTTP contract (docs/api.md), runs real scans, keeps results in memory,
 * and does NOT apply the private-address guard, so local MCP servers can be scanned.
 * Set ANTHROPIC_API_KEY to include the AI review. Never deploy this.
 */
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { candidateTargets, ruleCatalogue, scanFirstReachable, SCORING_VERSION, type AiReview, type Report } from "@mcpscore/core";
import { createReviewer } from "../lib/ai.js";
import { searchRegistry } from "../lib/registry.js";
import { classifyScanError, type ScanErrorCode } from "../lib/scan-errors.js";
import { isScanId, isServerId, normaliseServerUrl, searchQuerySchema, serverIdFor, submitScanSchema, ValidationError } from "../lib/validate.js";
import { demoServerNames, startDemoServers } from "./demo-servers.js";

const PORT = Number(process.env.PORT ?? 4000);
const DEMO_PORT = Number(process.env.DEMO_PORT ?? 4100);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "http://localhost:3000";

interface DevScan {
  scanId: string;
  serverId: string;
  url: string;
  status: "queued" | "running" | "done" | "failed";
  createdAt: string;
  updatedAt: string;
  score?: number;
  grade?: Report["score"]["grade"];
  error?: string;
  errorCode?: ScanErrorCode;
  report?: Report;
}

const scans = new Map<string, DevScan>();
const servers = new Map<
  string,
  { serverId: string; url: string; name: string | null; latestScanId: string; latestScore: number; latestGrade: string; toolCount: number; updatedAt: string }
>();

const reviews = new Map<string, AiReview>();
let reviewsToday = 0;
const reviewer = createReviewer({
  store: {
    getReview: async (key) => reviews.get(key) ?? null,
    putReview: async (key, review) => void reviews.set(key, review),
    takeDailyQuota: async (limit) => ++reviewsToday <= limit,
  },
  loadApiKey: async () => process.env.ANTHROPIC_API_KEY || null,
  dailyLimit: 50,
  timeoutMs: 90_000,
  effort: "medium",
});

async function runScan(record: DevScan): Promise<void> {
  record.status = "running";
  record.updatedAt = new Date().toISOString();
  try {
    const report = await scanFirstReachable(candidateTargets(record.url), { requestTimeoutMs: 15_000, reviewer });
    Object.assign(record, { status: "done", score: report.score.overall, grade: report.score.grade, report, updatedAt: new Date().toISOString() });
    servers.set(record.serverId, {
      serverId: record.serverId,
      url: record.url,
      name: report.server.name,
      latestScanId: record.scanId,
      latestScore: report.score.overall,
      latestGrade: report.score.grade,
      toolCount: report.server.toolCount,
      updatedAt: report.scannedAt,
    });
  } catch (error) {
    const failure = classifyScanError(error);
    Object.assign(record, { status: "failed", error: failure.message, errorCode: failure.code, updatedAt: new Date().toISOString() });
  }
}

async function route(req: IncomingMessage): Promise<{ status: number; body: unknown }> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const [, resource, id] = url.pathname.split("/");

  if (req.method === "POST" && url.pathname === "/scans") {
    const parsed = submitScanSchema.safeParse(await readJson(req));
    if (!parsed.success) return { status: 400, body: { error: 'Body must be JSON with a "url" string.' } };
    let normalised: string;
    try {
      normalised = normaliseServerUrl(parsed.data.url, { allowHttp: true });
    } catch (error) {
      if (error instanceof ValidationError) return { status: 400, body: { error: error.message } };
      throw error;
    }
    const now = new Date().toISOString();
    const record: DevScan = { scanId: randomUUID(), serverId: serverIdFor(normalised), url: normalised, status: "queued", createdAt: now, updatedAt: now };
    scans.set(record.scanId, record);
    setTimeout(() => void runScan(record), 300); // mimic queue latency so the progress page is visible
    return { status: 202, body: { scanId: record.scanId, serverId: record.serverId, status: record.status, reused: false } };
  }

  if (req.method === "GET" && resource === "scans" && isScanId(id)) {
    const record = scans.get(id);
    return record ? { status: 200, body: record } : { status: 404, body: { error: "Scan not found." } };
  }

  if (req.method === "GET" && resource === "servers" && isServerId(id)) {
    const record = servers.get(id);
    return record ? { status: 200, body: record } : { status: 404, body: { error: "Server not found." } };
  }

  if (req.method === "GET" && url.pathname === "/search") {
    const query = searchQuerySchema.safeParse(url.searchParams.get("q") ?? "");
    if (!query.success) return { status: 400, body: { error: "Search for 2 to 100 characters." } };
    try {
      return { status: 200, body: { query: query.data, results: await searchRegistry(query.data, { signal: AbortSignal.timeout(5_000) }) } };
    } catch {
      return { status: 502, body: { error: "Server search is unavailable right now. You can still paste a URL." } };
    }
  }

  if (req.method === "GET" && url.pathname === "/leaderboard") {
    // Same response shape as AWS. Paging is offset-based here; the cursor is opaque to clients either way.
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const offset = Number(url.searchParams.get("cursor") ?? 0);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { status: 400, body: { error: "limit must be a whole number from 1 to 100." } };
    if (!Number.isInteger(offset) || offset < 0) return { status: 400, body: { error: "Invalid cursor." } };
    const ranked = [...servers.values()].sort((a, b) => b.latestScore - a.latestScore || b.serverId.localeCompare(a.serverId));
    const page = ranked.slice(offset, offset + limit).map((s, i) => ({ ...s, rank: offset + i + 1 }));
    return { status: 200, body: { servers: page, nextCursor: offset + limit < ranked.length ? String(offset + limit) : null } };
  }

  if (req.method === "GET" && url.pathname === "/rules") {
    return { status: 200, body: { scoringVersion: SCORING_VERSION, rules: ruleCatalogue() } };
  }

  return { status: 404, body: { error: "Not found." } };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": ALLOWED_ORIGIN,
    "access-control-allow-methods": "GET, POST",
    "access-control-allow-headers": "content-type",
  });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const api = createServer((req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, undefined);
  route(req).then(
    ({ status, body }) => send(res, status, body),
    (error: unknown) => {
      console.error(error);
      send(res, 500, { error: "Internal error." });
    },
  );
});

await startDemoServers(DEMO_PORT);
api.listen(PORT, "127.0.0.1", () => {
  console.log(`Local API:     http://localhost:${PORT}`);
  console.log("Demo servers:  " + demoServerNames().map((n) => `http://localhost:${DEMO_PORT}/${n}/mcp`).join("\n               "));
});
