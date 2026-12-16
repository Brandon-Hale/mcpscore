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

  it("creates five Lambdas on the Node 26 ARM runtime", () => {
    const functions = prod.findResources("AWS::Lambda::Function", { Properties: { Runtime: "nodejs26.x" } });
    expect(Object.keys(functions)).toHaveLength(5);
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

  it("throttles the API", () => {
    prod.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 },
    });
  });
});
