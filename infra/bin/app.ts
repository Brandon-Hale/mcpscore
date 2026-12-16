import { App } from "aws-cdk-lib";
import { BackendStack, type Stage } from "../lib/backend-stack.js";

const app = new App();

const stage = app.node.tryGetContext("stage") as Stage;
if (stage !== "dev" && stage !== "prod") throw new Error('Context "stage" must be "dev" or "prod".');

// Values passed with `cdk -c key=value` arrive as strings, so accept a JSON list too.
const rawOrigins = app.node.tryGetContext("allowedOrigins") as unknown;
const allowedOrigins = typeof rawOrigins === "string" ? (JSON.parse(rawOrigins) as unknown) : rawOrigins;
if (!Array.isArray(allowedOrigins) || allowedOrigins.some((o) => typeof o !== "string")) {
  throw new Error('Context "allowedOrigins" must be a list of origins, e.g. ["https://mcpscore.vercel.app"].');
}

new BackendStack(app, `McpScore-${stage}`, {
  stage,
  allowedOrigins,
  budgetEmail: app.node.tryGetContext("budgetEmail") as string | undefined,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  tags: { project: "mcpscore", stage },
});
