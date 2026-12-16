import path from "node:path";
import { fileURLToPath } from "node:url";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import { CorsHttpMethod, HttpApi, HttpMethod, type CfnStage } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import { CfnAlarm } from "aws-cdk-lib/aws-cloudwatch";
import { AttributeType, Billing, TableV2 } from "aws-cdk-lib/aws-dynamodb";
import { Architecture, LoggingFormat, Runtime } from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { NodejsFunction, OutputFormat, type NodejsFunctionProps } from "aws-cdk-lib/aws-lambda-nodejs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { BlockPublicAccess, Bucket, BucketEncryption, ObjectOwnership } from "aws-cdk-lib/aws-s3";
import { Queue, QueueEncryption } from "aws-cdk-lib/aws-sqs";
import type { Construct } from "constructs";

export type Stage = "dev" | "prod";

export interface BackendStackProps extends StackProps {
  stage: Stage;
  /** Origins allowed to call the API from a browser, e.g. the Vercel domain. */
  allowedOrigins: string[];
  /** Optional address for monthly budget alerts. */
  budgetEmail?: string;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const handlerPath = (name: string) => path.join(repoRoot, "apps/api/src/handlers", `${name}.ts`);

const SCAN_WORKER_TIMEOUT = Duration.seconds(90);

export class BackendStack extends Stack {
  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);
    const isProd = props.stage === "prod";
    const removalPolicy = isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ---- Storage ----
    const table = new TableV2(this, "Table", {
      partitionKey: { name: "PK", type: AttributeType.STRING },
      sortKey: { name: "SK", type: AttributeType.STRING },
      billing: Billing.onDemand(),
      timeToLiveAttribute: "ttl",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: isProd },
      deletionProtection: isProd,
      removalPolicy,
      globalSecondaryIndexes: [
        { indexName: "GSI1", partitionKey: { name: "GSI1PK", type: AttributeType.STRING }, sortKey: { name: "GSI1SK", type: AttributeType.STRING } },
        { indexName: "GSI2", partitionKey: { name: "GSI2PK", type: AttributeType.STRING }, sortKey: { name: "GSI2SK", type: AttributeType.STRING } },
      ],
    });

    const reports = new Bucket(this, "Reports", {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy,
      autoDeleteObjects: !isProd,
    });

    // ---- Queue ----
    const deadLetterQueue = new Queue(this, "ScanDLQ", {
      retentionPeriod: Duration.days(14),
      encryption: QueueEncryption.SQS_MANAGED,
      enforceSSL: true,
    });
    const scanQueue = new Queue(this, "ScanQueue", {
      // AWS recommends at least 6x the consumer's timeout.
      visibilityTimeout: Duration.seconds(SCAN_WORKER_TIMEOUT.toSeconds() * 6),
      encryption: QueueEncryption.SQS_MANAGED,
      enforceSSL: true,
      deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: 3 },
    });

    // ---- Functions ----
    const fn = (name: string, overrides: Partial<NodejsFunctionProps> = {}) =>
      new NodejsFunction(this, name, {
        entry: handlerPath(name),
        runtime: Runtime.NODEJS_26_X,
        architecture: Architecture.ARM_64,
        memorySize: 256,
        timeout: Duration.seconds(10),
        loggingFormat: LoggingFormat.JSON,
        logGroup: new LogGroup(this, `${name}-logs`, { retention: RetentionDays.ONE_MONTH, removalPolicy }),
        projectRoot: repoRoot,
        depsLockFilePath: path.join(repoRoot, "pnpm-lock.yaml"),
        bundling: {
          format: OutputFormat.ESM,
          target: "node26",
          minify: true,
          sourceMap: true,
          // Bundle the AWS SDK too, so deployed code runs the exact versions in pnpm-lock.yaml
          // rather than whatever version the Lambda runtime happens to ship.
          externalModules: [],
          // Lets bundled CommonJS dependencies call require() inside the ESM bundle.
          banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
        },
        ...overrides,
        environment: {
          NODE_OPTIONS: "--enable-source-maps",
          TABLE_NAME: table.tableName,
          ...overrides.environment,
        },
      });

    const submitScan = fn("submit-scan", { environment: { QUEUE_URL: scanQueue.queueUrl } });
    const getScan = fn("get-scan", { environment: { BUCKET_NAME: reports.bucketName } });
    const getServer = fn("get-server");
    const getRules = fn("get-rules");
    const search = fn("search");
    const scanWorker = fn("scan-worker", {
      memorySize: 512,
      timeout: SCAN_WORKER_TIMEOUT,
      environment: { BUCKET_NAME: reports.bucketName },
    });

    // Least-privilege grants.
    table.grantReadWriteData(submitScan);
    scanQueue.grantSendMessages(submitScan);
    table.grantReadData(getScan);
    reports.grantRead(getScan);
    table.grantReadData(getServer);
    table.grantReadWriteData(scanWorker);
    reports.grantPut(scanWorker);

    scanWorker.addEventSource(
      new SqsEventSource(scanQueue, {
        batchSize: 1,
        reportBatchItemFailures: true,
        // Caps parallel scans, which also caps cost and outbound load.
        maxConcurrency: isProd ? 10 : 2,
      }),
    );

    // ---- HTTP API ----
    const api = new HttpApi(this, "Api", {
      corsPreflight: {
        allowOrigins: props.allowedOrigins,
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST],
        allowHeaders: ["content-type"],
        maxAge: Duration.hours(1),
      },
    });
    const stageResource = api.defaultStage?.node.defaultChild as CfnStage;
    stageResource.defaultRouteSettings = { throttlingRateLimit: isProd ? 20 : 5, throttlingBurstLimit: isProd ? 40 : 10 };

    api.addRoutes({ path: "/scans", methods: [HttpMethod.POST], integration: new HttpLambdaIntegration("SubmitScan", submitScan) });
    api.addRoutes({ path: "/scans/{scanId}", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("GetScan", getScan) });
    api.addRoutes({ path: "/servers/{serverId}", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("GetServer", getServer) });
    api.addRoutes({ path: "/rules", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("GetRules", getRules) });
    api.addRoutes({ path: "/search", methods: [HttpMethod.GET], integration: new HttpLambdaIntegration("Search", search) });

    // ---- Operations ----
    new CfnAlarm(this, "DLQNotEmpty", {
      alarmDescription: "Scan jobs are failing repeatedly and landing in the dead-letter queue.",
      namespace: "AWS/SQS",
      metricName: "ApproximateNumberOfMessagesVisible",
      dimensions: [{ name: "QueueName", value: deadLetterQueue.queueName }],
      statistic: "Maximum",
      period: 300,
      evaluationPeriods: 1,
      threshold: 1,
      comparisonOperator: "GreaterThanOrEqualToThreshold",
      treatMissingData: "notBreaching",
    });

    if (props.budgetEmail) {
      new CfnBudget(this, "MonthlyBudget", {
        budget: { budgetType: "COST", timeUnit: "MONTHLY", budgetLimit: { amount: isProd ? 20 : 5, unit: "USD" } },
        notificationsWithSubscribers: [80, 100].map((threshold) => ({
          notification: { notificationType: "ACTUAL", comparisonOperator: "GREATER_THAN", threshold, thresholdType: "PERCENTAGE" },
          subscribers: [{ subscriptionType: "EMAIL", address: props.budgetEmail! }],
        })),
      });
    }

    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
  }
}
