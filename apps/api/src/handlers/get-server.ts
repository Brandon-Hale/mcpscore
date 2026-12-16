import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { getServer } from "../lib/db.js";
import { error, json } from "../lib/http.js";
import { isServerId } from "../lib/validate.js";

/** GET /servers/{serverId}: latest score, used by badges and server pages. */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  const serverId = event.pathParameters?.serverId;
  if (!isServerId(serverId)) return error(400, "Invalid server id.");

  const server = await getServer(serverId);
  if (!server) return error(404, "Server not found.");
  return json(200, server, 300);
}
