import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { aiReviewSchema, type AiReview, type Grade } from "@mcpscore/core";
import { z } from "zod";
import type { ReviewStore } from "./ai.js";
import { config } from "./config.js";
import type { ScanError, ScanErrorCode } from "./scan-errors.js";

/**
 * Single-table layout:
 *   Scan    PK=SCAN#<scanId>           SK=SCAN   GSI1: SERVER#<serverId> / <createdAt>
 *   Server  PK=SERVER#<serverId>       SK=META   GSI2: LEADERBOARD / <score>#<serverId>
 *   Rate    PK=RATE#<ip>#<hourWindow>  SK=RATE   expires via TTL
 *   Review  PK=AIREVIEW#<cacheKey>     SK=AIREVIEW  cached AI review, expires via TTL
 *   Quota   PK=AIQUOTA#<yyyy-mm-dd>    SK=AIQUOTA   AI reviews started that day, expires via TTL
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
  /** Missing on records written before tool counts were stored. */
  toolCount?: number;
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
  return Item ? toServer(Item) : null;
}

export interface LeaderboardPage {
  servers: (ServerRecord & { rank: number })[];
  nextCursor: string | null;
}

/** Servers by latest score, highest first. Only servers with a successful scan are listed. */
export async function listLeaderboard(limit: number, cursor: LeaderboardCursor | null): Promise<LeaderboardPage> {
  const { Items = [], LastEvaluatedKey } = await doc.send(
    new QueryCommand({
      TableName: config.tableName,
      IndexName: "GSI2",
      KeyConditionExpression: "GSI2PK = :pk",
      ExpressionAttributeValues: { ":pk": "LEADERBOARD" },
      ScanIndexForward: false,
      Limit: limit,
      ...(cursor ? { ExclusiveStartKey: cursor.key } : {}),
    }),
  );
  const firstRank = cursor?.rank ?? 1;
  const servers = Items.map((item, i) => ({ ...toServer(item), rank: firstRank + i }));
  const next = LastEvaluatedKey ? encodeCursor({ key: LastEvaluatedKey as LeaderboardCursor["key"], rank: firstRank + Items.length }) : null;
  return { servers, nextCursor: next };
}

export interface LeaderboardCursor {
  key: { PK: string; SK: string; GSI2PK: string; GSI2SK: string };
  rank: number;
}

const cursorSchema = z.object({
  key: z.object({
    PK: z.string().regex(/^SERVER#[A-Za-z0-9_-]{22}$/),
    SK: z.literal("META"),
    GSI2PK: z.literal("LEADERBOARD"),
    GSI2SK: z.string().regex(/^\d{3}#[A-Za-z0-9_-]{22}$/),
  }),
  rank: z.number().int().min(1).max(1_000_000),
});

export function encodeCursor(cursor: LeaderboardCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/** Returns null for anything that is not a cursor this API issued. */
export function decodeCursor(raw: string): LeaderboardCursor | null {
  if (raw.length > 500) return null;
  try {
    const parsed = cursorSchema.safeParse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function toServer(item: Record<string, unknown>): ServerRecord {
  const record = item as unknown as ServerRecord;
  return {
    serverId: record.serverId,
    url: record.url,
    name: record.name ?? null,
    latestScanId: record.latestScanId,
    latestScore: record.latestScore,
    latestGrade: record.latestGrade,
    ...(typeof record.toolCount === "number" ? { toolCount: record.toolCount } : {}),
    updatedAt: record.updatedAt,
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

const REVIEW_TTL_SECONDS = 90 * 24 * 3600;

/** AI review cache and daily limit, stored in the main table. */
export const dynamoReviewStore: ReviewStore = {
  async getReview(cacheKey) {
    const { Item } = await doc.send(new GetCommand({ TableName: config.tableName, Key: { PK: `AIREVIEW#${cacheKey}`, SK: "AIREVIEW" } }));
    const parsed = aiReviewSchema.safeParse(Item?.review);
    return parsed.success ? parsed.data : null;
  },
  async putReview(cacheKey, review: AiReview) {
    await doc.send(
      new PutCommand({
        TableName: config.tableName,
        Item: { PK: `AIREVIEW#${cacheKey}`, SK: "AIREVIEW", review, createdAt: new Date().toISOString(), ttl: Math.floor(Date.now() / 1000) + REVIEW_TTL_SECONDS },
      }),
    );
  },
  async takeDailyQuota(limit) {
    const day = new Date().toISOString().slice(0, 10);
    try {
      await doc.send(
        new UpdateCommand({
          TableName: config.tableName,
          Key: { PK: `AIQUOTA#${day}`, SK: "AIQUOTA" },
          UpdateExpression: "ADD #count :one SET #ttl = if_not_exists(#ttl, :ttl)",
          ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
          ExpressionAttributeNames: { "#count": "count", "#ttl": "ttl" },
          ExpressionAttributeValues: { ":one": 1, ":limit": limit, ":ttl": Math.floor(Date.now() / 1000) + 2 * 24 * 3600 },
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return false;
      throw error;
    }
  },
};

function toScan(item: Record<string, unknown>): ScanRecord {
  const { PK: _pk, SK: _sk, GSI1PK: _g1, GSI1SK: _g1s, ...rest } = item;
  return rest as unknown as ScanRecord;
}
