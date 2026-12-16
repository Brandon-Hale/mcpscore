import type { SQSBatchResponse, SQSEvent, SQSRecord } from "aws-lambda";
import { candidateTargets, scanFirstReachable, type Report } from "@mcpscore/core";
import { createReviewer, ssmApiKeyLoader } from "../lib/ai.js";
import { putReport, reportKeyFor, type ScanJob } from "../lib/aws.js";
import { config } from "../lib/config.js";
import { claimScan, completeScan, dynamoReviewStore, failScan, releaseScan, upsertServer } from "../lib/db.js";
import { classifyScanError } from "../lib/scan-errors.js";
import { safeFetch } from "../lib/ssrf.js";

/** Longer than the worker Lambda's 180 s timeout, so a live worker is never displaced. */
const WORKER_LEASE_MS = 240_000;

/** Created once per container, so the API key is fetched from SSM once. */
const reviewer = createReviewer({
  store: dynamoReviewStore,
  loadApiKey: ssmApiKeyLoader(config.anthropicKeyParameter),
  dailyLimit: config.aiDailyLimit,
  timeoutMs: config.aiTimeoutMs,
  effort: config.aiEffort,
});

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
  // A worker that held the scan longer than the Lambda timeout has died; its scan can be retaken.
  const staleBefore = new Date(Date.now() - WORKER_LEASE_MS).toISOString();
  if (!(await claimScan(job.scanId, staleBefore))) return; // finished, or held by a live worker

  let report: Report;
  try {
    // Tries the given URL, or the usual endpoints (/mcp, /, /sse) when no path was given.
    report = await scanFirstReachable(candidateTargets(job.url), {
      fetch: safeFetch,
      requestTimeoutMs: config.scanTimeoutMs,
      deadlineMs: config.scanDeadlineMs,
      reviewer,
    });
  } catch (error) {
    const failure = classifyScanError(error);
    console.warn(JSON.stringify({ msg: "scan failed", scanId: job.scanId, code: failure.code, error: String(error) }));
    await failScan(job.scanId, failure);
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
      toolCount: report.server.toolCount,
      updatedAt: report.scannedAt,
    });
  } catch (error) {
    await releaseScan(job.scanId);
    throw error;
  }
}
