import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { BackendStack } from "../lib/backend-stack.js";

const synth = (stage: "dev" | "prod") =>
  Template.fromStack(new BackendStack(new App(), `Test-${stage}`, { stage, allowedOrigins: ["https://example.vercel.app"] }));

describe("BackendStack", () => {
  let prod: Template;
  beforeAll(() => {
    prod = synth("prod");
  }, 120_000);

  it("creates seven Lambdas on the Node 26 ARM runtime", () => {
    const functions = prod.findResources("AWS::Lambda::Function", { Properties: { Runtime: "nodejs26.x" } });
    expect(Object.keys(functions)).toHaveLength(7);
    for (const fn of Object.values(functions)) expect(fn.Properties.Architectures).toEqual(["arm64"]);
  });

  it("protects production data", () => {
    prod.hasResource("AWS::DynamoDB::GlobalTable", { DeletionPolicy: "Retain" });
    prod.hasResourceProperties("AWS::DynamoDB::GlobalTable", { Replicas: [Match.objectLike({ DeletionProtectionEnabled: true })] });
    prod.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
    });
  });

  it("sends failed scans to a dead-letter queue", () => {
    prod.hasResourceProperties("AWS::SQS::Queue", { RedrivePolicy: Match.objectLike({ maxReceiveCount: 3 }) });
  });

  it("restricts CORS to the configured origins", () => {
    prod.hasResourceProperties("AWS::ApiGatewayV2::Api", {
      CorsConfiguration: Match.objectLike({ AllowOrigins: ["https://example.vercel.app"] }),
    });
  });

  it("serves the leaderboard", () => {
    prod.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "GET /leaderboard" });
  });

  it("lets only the scan worker read the Anthropic key, from one parameter", () => {
    const policies = prod.findResources("AWS::IAM::Policy");
    const statements = Object.values(policies).flatMap((p) =>
      (p.Properties.PolicyDocument.Statement as { Action: unknown; Resource: unknown }[]).map((st) => ({ policy: p, st })),
    );
    const ssm = statements.filter(({ st }) => JSON.stringify(st.Action).includes("ssm:"));
    expect(ssm).toHaveLength(1);
    expect(ssm[0]!.st.Action).toBe("ssm:GetParameter");
    expect(JSON.stringify(ssm[0]!.st.Resource)).toContain("parameter/mcpscore/prod/anthropic-api-key");
    expect(JSON.stringify(ssm[0]!.policy.Properties.Roles)).toContain("scanworker");
    prod.hasResourceProperties("AWS::Lambda::Function", {
      Timeout: 180,
      Environment: { Variables: Match.objectLike({ ANTHROPIC_API_KEY_PARAMETER: "/mcpscore/prod/anthropic-api-key" }) },
    });
  });

  it("throttles the API", () => {
    prod.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 },
    });
  });
});
