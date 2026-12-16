import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { decodeCursor, listLeaderboard } from "../lib/db.js";
import { error, json } from "../lib/http.js";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

/** GET /leaderboard?limit=&cursor=: servers scanned on this site, highest score first. */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const params = event.queryStringParameters ?? {};

  const limit = params.limit === undefined ? DEFAULT_LIMIT : Number(params.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return error(400, `limit must be a whole number from 1 to ${MAX_LIMIT}.`);

  const cursor = params.cursor ? decodeCursor(params.cursor) : null;
  if (params.cursor && !cursor) return error(400, "Invalid cursor.");

  return json(200, await listLeaderboard(limit, cursor), 60);
}
