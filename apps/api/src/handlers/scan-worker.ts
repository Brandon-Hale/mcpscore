import type { SQSBatchResponse, SQSEvent, SQSRecord } from "aws-lambda";
import { scan, type Report } from "@mcpscore/core";
import { putReport, reportKeyFor, type ScanJob } from "../lib/aws.js";
import { config } from "../lib/config.js";
import { claimScan, completeScan, failScan, releaseScan, upsertServer } from "../lib/db.js";
import { safeFetch } from "../lib/ssrf.js";

/**
 * Processes scan jobs from SQS. Problems with the scanned server (unreachable, timeout,
 * blocked address) mark the scan failed. Infrastructure errors are rethrown so SQS retries
 * the message and eventually moves it to the dead-letter queue.
 */
export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
  const batchItemFailures: SQSBatchResponse["batchItemFailures"] = [];
  for (const record of event.Records) {
    try {
      await processRecord(record);
    } catch (error) {
      console.error(JSON.stringify({ msg: "scan job failed", messageId: record.messageId, error: String(error) }));
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures };
}

async function processRecord(record: SQSRecord): Promise<void> {
  const job = JSON.parse(record.body) as ScanJob;
  if (!(await claimScan(job.scanId))) return; // already handled by another delivery

  let report: Report;
  try {
    report = await scan({ type: "http", url: job.url }, { fetch: safeFetch, requestTimeoutMs: config.scanTimeoutMs });
  } catch (error) {
    await failScan(job.scanId, describeScanError(error));
    return;
  }

  try {
    const reportKey = reportKeyFor(job.scanId);
    await putReport(reportKey, report);
    await completeScan(job.scanId, { score: report.score.overall, grade: report.score.grade, reportKey });
    await upsertServer({
      serverId: job.serverId,
      url: job.url,
      name: report.server.name,
      latestScanId: job.scanId,
      latestScore: report.score.overall,
      latestGrade: report.score.grade,
      updatedAt: report.scannedAt,
    });
  } catch (error) {
    await releaseScan(job.scanId);
    throw error;
  }
}

function describeScanError(error: unknown): string {
  const seen = new Set<unknown>();
  let current: unknown = error;
  // fetch wraps network errors; surface the root cause (e.g. a blocked address).
  while (current instanceof Error && current.cause && !seen.has(current.cause)) {
    seen.add(current);
    current = current.cause;
  }
  const message = current instanceof Error ? current.message : String(current);
  return `Could not scan server: ${message}`;
}
