import { App } from "aws-cdk-lib";
import { BackendStack, type Stage } from "../lib/backend-stack.js";

const app = new App();

const stage = app.node.tryGetContext("stage") as Stage;
if (stage !== "dev" && stage !== "prod") throw new Error('Context "stage" must be "dev" or "prod".');

const allowedOrigins = parseOrigins(app.node.tryGetContext("allowedOrigins"));

new BackendStack(app, `McpScore-${stage}`, {
  stage,
  allowedOrigins,
  budgetEmail: app.node.tryGetContext("budgetEmail") as string | undefined,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  tags: { project: "mcpscore", stage },
});

/**
 * Values passed with `cdk -c key=value` arrive as strings. Accept a JSON list or a
 * comma-separated list, because some shells (Windows PowerShell) strip JSON quotes.
 */
function parseOrigins(raw: unknown): string[] {
  const list =
    typeof raw === "string"
      ? raw.trim().startsWith("[")
        ? (JSON.parse(raw) as unknown)
        : raw.split(",").map((o) => o.trim()).filter(Boolean)
      : raw;
  if (!Array.isArray(list) || list.length === 0 || list.some((o) => typeof o !== "string" || !/^https?:\/\/[^/]+$/.test(o))) {
    throw new Error('Context "allowedOrigins" must list origins, e.g. "https://mcpscore.vercel.app,http://localhost:3000".');
  }
  return list as string[];
}
