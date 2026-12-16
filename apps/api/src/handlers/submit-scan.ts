import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { enqueueScan } from "../lib/aws.js";
import { config } from "../lib/config.js";
import { createScan, failScan, getLatestScanForServer, isRateLimited } from "../lib/db.js";
import { error, json } from "../lib/http.js";
import { normaliseServerUrl, serverIdFor, submitScanSchema, ValidationError } from "../lib/validate.js";

/** POST /scans  { "url": "https://..." } */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const body = parseBody(event);
  const parsed = submitScanSchema.safeParse(body);
  if (!parsed.success) return error(400, "Body must be JSON with a \"url\" string (a URL or a domain).");

  let url: string;
  try {
    url = normaliseServerUrl(parsed.data.url);
  } catch (e) {
    if (e instanceof ValidationError) return error(400, e.message);
    throw e;
  }
  const serverId = serverIdFor(url);

  // Reuse a scan that is in progress or recent, so repeat submissions cost nothing.
  const latest = await getLatestScanForServer(serverId);
  if (latest && isReusable(latest)) {
    return json(200, { scanId: latest.scanId, serverId, status: latest.status, reused: true });
  }

  if (await isRateLimited(event.requestContext.http.sourceIp, config.rateLimitPerHour)) {
    return error(429, "Too many scans from this address. Try again later.");
  }

  const scan = await createScan({ scanId: randomUUID(), serverId, url });
  try {
    await enqueueScan({ scanId: scan.scanId, serverId, url });
  } catch (e) {
    // Without this the scan would sit in "queued" and block rescans of this server.
    await failScan(scan.scanId, { code: "unknown", message: "The scan could not be started. Please try again." });
    throw e;
  }
  return json(202, { scanId: scan.scanId, serverId, status: scan.status, reused: false });
}

/** Exported for tests. */
export function isReusable(scan: { status: string; createdAt: string; updatedAt: string }, now = Date.now()): boolean {
  if (scan.status === "queued" || scan.status === "running") {
    // An in-progress scan that has not moved for a while was abandoned; start a fresh one.
    return (now - Date.parse(scan.updatedAt)) / 1000 < config.staleScanSeconds;
  }
  return scan.status === "done" && (now - Date.parse(scan.createdAt)) / 1000 < config.dedupeWindowSeconds;
}

function parseBody(event: APIGatewayProxyEventV2): unknown {
  if (!event.body) return undefined;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
