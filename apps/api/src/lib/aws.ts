import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import type { Report } from "@mcpscore/core";
import { config } from "./config.js";

const s3 = new S3Client({});
const sqs = new SQSClient({});

export interface ScanJob {
  scanId: string;
  serverId: string;
  url: string;
}

export async function enqueueScan(job: ScanJob): Promise<void> {
  await sqs.send(new SendMessageCommand({ QueueUrl: config.queueUrl, MessageBody: JSON.stringify(job) }));
}

export const reportKeyFor = (scanId: string) => `reports/${scanId}.json`;

export async function putReport(key: string, report: Report): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: JSON.stringify(report),
      ContentType: "application/json",
    }),
  );
}

export async function getReport(key: string): Promise<Report> {
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: config.bucketName, Key: key }));
  if (!Body) throw new Error(`Report ${key} has no body`);
  return JSON.parse(await Body.transformToString()) as Report;
}
