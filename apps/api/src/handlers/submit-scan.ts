import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { enqueueScan } from "../lib/aws.js";
import { config } from "../lib/config.js";
import { createScan, getLatestScanForServer, isRateLimited } from "../lib/db.js";
import { error, json } from "../lib/http.js";
import { normaliseServerUrl, serverIdFor, submitScanSchema, ValidationError } from "../lib/validate.js";

/** POST /scans  { "url": "https://..." } */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const body = parseBody(event);
  const parsed = submitScanSchema.safeParse(body);
  if (!parsed.success) return error(400, "Body must be JSON with a \"url\" string.");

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
  if (latest && isReusable(latest.status, latest.createdAt)) {
    return json(200, { scanId: latest.scanId, serverId, status: latest.status, reused: true });
  }

  if (await isRateLimited(event.requestContext.http.sourceIp, config.rateLimitPerHour)) {
    return error(429, "Too many scans from this address. Try again later.");
  }

  const scan = await createScan({ scanId: randomUUID(), serverId, url });
  await enqueueScan({ scanId: scan.scanId, serverId, url });
  return json(202, { scanId: scan.scanId, serverId, status: scan.status, reused: false });
}

function isReusable(status: string, createdAt: string): boolean {
  if (status === "queued" || status === "running") return true;
  const ageSeconds = (Date.now() - Date.parse(createdAt)) / 1000;
  return status === "done" && ageSeconds < config.dedupeWindowSeconds;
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
