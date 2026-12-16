import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { ruleCatalogue, SCORING_VERSION } from "@mcpscore/core";
import { json } from "../lib/http.js";

const body = { scoringVersion: SCORING_VERSION, rules: ruleCatalogue() };

/** GET /rules: documentation for every check. Changes only on deploy. */
export async function handler(): Promise<APIGatewayProxyStructuredResultV2> {
  return json(200, body, 3600);
}
