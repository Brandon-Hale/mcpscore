import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { getReport } from "../lib/aws.js";
import { getScan } from "../lib/db.js";
import { error, json } from "../lib/http.js";
import { isScanId } from "../lib/validate.js";

/** GET /scans/{scanId} */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const scanId = event.pathParameters?.scanId;
  if (!isScanId(scanId)) return error(400, "Invalid scan id.");

  const scan = await getScan(scanId);
  if (!scan) return error(404, "Scan not found.");

  if (scan.status === "done" && scan.reportKey) {
    const report = await getReport(scan.reportKey);
    // Finished reports never change, so they can be cached.
    return json(200, { ...publicFields(scan), report }, 3600);
  }
  return json(200, publicFields(scan));
}

function publicFields(scan: NonNullable<Awaited<ReturnType<typeof getScan>>>) {
  const { reportKey: _reportKey, ...rest } = scan;
  return rest;
}
