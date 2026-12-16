import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { Grade } from "@mcpscore/core";
import { config } from "./config.js";
import type { ScanError, ScanErrorCode } from "./scan-errors.js";

/**
 * Single-table layout:
 *   Scan    PK=SCAN#<scanId>           SK=SCAN   GSI1: SERVER#<serverId> / <createdAt>
 *   Server  PK=SERVER#<serverId>       SK=META   GSI2: LEADERBOARD / <score>#<serverId>
 *   Rate    PK=RATE#<ip>#<hourWindow>  SK=RATE   expires via TTL
 */
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

export type ScanStatus = "queued" | "running" | "done" | "failed";

export interface ScanRecord {
  scanId: string;
  serverId: string;
  url: string;
  status: ScanStatus;
  createdAt: string;
  updatedAt: string;
  score?: number;
  grade?: Grade;
  reportKey?: string;
  error?: string;
  errorCode?: ScanErrorCode;
}

export interface ServerRecord {
  serverId: string;
  url: string;
  name: string | null;
  latestScanId: string;
  latestScore: number;
  latestGrade: Grade;
  updatedAt: string;
}

const scanKey = (scanId: string) => ({ PK: `SCAN#${scanId}`, SK: "SCAN" });
const serverKey = (serverId: string) => ({ PK: `SERVER#${serverId}`, SK: "META" });

export async function createScan(scan: Pick<ScanRecord, "scanId" | "serverId" | "url">): Promise<ScanRecord> {
  const now = new Date().toISOString();
  const record: ScanRecord = { ...scan, status: "queued", createdAt: now, updatedAt: now };
  await doc.send(
    new PutCommand({
      TableName: config.tableName,
      Item: { ...scanKey(scan.scanId), GSI1PK: `SERVER#${scan.serverId}`, GSI1SK: now, ...record },
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
  return record;
}

export async function getScan(scanId: string): Promise<ScanRecord | null> {
  const { Item } = await doc.send(new GetCommand({ TableName: config.tableName, Key: scanKey(scanId) }));
  return Item ? toScan(Item) : null;
}

export async function getLatestScanForServer(serverId: string): Promise<ScanRecord | null> {
  const { Items } = await doc.send(
    new QueryCommand({
      TableName: config.tableName,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": `SERVER#${serverId}` },
      ScanIndexForward: false,
      Limit: 1,
    }),
  );
  return Items?.[0] ? toScan(Items[0]) : null;
}

/**
 * Moves a queued scan to running. Also reclaims a scan left "running" by a worker that died
 * (e.g. a Lambda timeout) once it is older than `staleBefore`. Returns false if the scan is
 * finished or another worker holds it.
 */
export async function claimScan(scanId: string, staleBefore: string): Promise<boolean> {
  try {
    await doc.send(
      new UpdateCommand({
        TableName: config.tableName,
        Key: scanKey(scanId),
        UpdateExpression: "SET #status = :running, updatedAt = :now",
        ConditionExpression: "#status = :queued OR (#status = :running AND updatedAt < :staleBefore)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":running": "running", ":queued": "queued", ":now": new Date().toISOString(), ":staleBefore": staleBefore },
      }),
    );
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}

/** Lets a retried message run again after an infrastructure failure. */
export async function releaseScan(scanId: string): Promise<void> {
  await doc.send(
    new UpdateCommand({
      TableName: config.tableName,
      Key: scanKey(scanId),
      UpdateExpression: "SET #status = :queued, updatedAt = :now",
      ConditionExpression: "#status = :running",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":running": "running", ":queued": "queued", ":now": new Date().toISOString() },
    }),
  ).catch((error: unknown) => {
    if (!(error instanceof ConditionalCheckFailedException)) throw error;
  });
}

export async function completeScan(scanId: string, result: { score: number; grade: Grade; reportKey: string }): Promise<void> {
  await doc.send(
    new UpdateCommand({
      TableName: config.tableName,
      Key: scanKey(scanId),
      UpdateExpression: "SET #status = :done, score = :score, grade = :grade, reportKey = :key, updatedAt = :now",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":done": "done",
        ":score": result.score,
        ":grade": result.grade,
        ":key": result.reportKey,
        ":now": new Date().toISOString(),
      },
    }),
  );
}

export async function failScan(scanId: string, failure: ScanError): Promise<void> {
  await doc.send(
    new UpdateCommand({
      TableName: config.tableName,
      Key: scanKey(scanId),
      UpdateExpression: "SET #status = :failed, #error = :message, errorCode = :code, updatedAt = :now",
      ExpressionAttributeNames: { "#status": "status", "#error": "error" },
      ExpressionAttributeValues: { ":failed": "failed", ":message": failure.message, ":code": failure.code, ":now": new Date().toISOString() },
    }),
  );
}

/** Records a server's latest result, ignoring results older than the one already stored. */
export async function upsertServer(server: ServerRecord): Promise<void> {
  try {
    await doc.send(
      new PutCommand({
        TableName: config.tableName,
        Item: {
          ...serverKey(server.serverId),
          GSI2PK: "LEADERBOARD",
          GSI2SK: `${String(server.latestScore).padStart(3, "0")}#${server.serverId}`,
          ...server,
        },
        ConditionExpression: "attribute_not_exists(PK) OR updatedAt < :updatedAt",
        ExpressionAttributeValues: { ":updatedAt": server.updatedAt },
      }),
    );
  } catch (error) {
    if (!(error instanceof ConditionalCheckFailedException)) throw error;
  }
}

export async function getServer(serverId: string): Promise<ServerRecord | null> {
  const { Item } = await doc.send(new GetCommand({ TableName: config.tableName, Key: serverKey(serverId) }));
  if (!Item) return null;
  return {
    serverId: Item.serverId,
    url: Item.url,
    name: Item.name ?? null,
    latestScanId: Item.latestScanId,
    latestScore: Item.latestScore,
    latestGrade: Item.latestGrade,
    updatedAt: Item.updatedAt,
  };
}

/** Fixed-window counter per IP. Returns true when the caller is over the limit. */
export async function isRateLimited(ip: string, limitPerHour: number): Promise<boolean> {
  const window = Math.floor(Date.now() / 3_600_000);
  const { Attributes } = await doc.send(
    new UpdateCommand({
      TableName: config.tableName,
      Key: { PK: `RATE#${ip}#${window}`, SK: "RATE" },
      UpdateExpression: "ADD #count :one SET #ttl = if_not_exists(#ttl, :ttl)",
      ExpressionAttributeNames: { "#count": "count", "#ttl": "ttl" },
      ExpressionAttributeValues: { ":one": 1, ":ttl": (window + 2) * 3600 },
      ReturnValues: "UPDATED_NEW",
    }),
  );
  return (Attributes?.count as number) > limitPerHour;
}

function toScan(item: Record<string, unknown>): ScanRecord {
  const { PK: _pk, SK: _sk, GSI1PK: _g1, GSI1SK: _g1s, ...rest } = item;
  return rest as unknown as ScanRecord;
}
