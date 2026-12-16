import { z } from "zod";

export const REPORT_SCHEMA_VERSION = "1";

const category = z.enum(["quality", "security", "performance", "compliance"]);

export const findingSchema = z.object({
  ruleId: z.string(),
  category,
  severity: z.enum(["info", "warn", "error"]),
  message: z.string(),
  target: z.string().optional(),
});

const MAX_DESCRIPTION_LENGTH = 2_000;

export const toolSummarySchema = z.object({
  name: z.string(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  parameterCount: z.number().int().nonnegative(),
  readOnly: z.boolean().nullable(),
  destructive: z.boolean().nullable(),
});

export type ToolSummary = z.infer<typeof toolSummarySchema>;

export function summariseTool(tool: {
  name: string;
  title?: string;
  description?: string;
  inputSchema: unknown;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; title?: string };
}): ToolSummary {
  const properties = (tool.inputSchema as { properties?: unknown } | null)?.properties;
  return {
    name: tool.name,
    title: tool.title ?? tool.annotations?.title ?? null,
    description: tool.description ? tool.description.slice(0, MAX_DESCRIPTION_LENGTH) : null,
    parameterCount: typeof properties === "object" && properties !== null ? Object.keys(properties).length : 0,
    readOnly: tool.annotations?.readOnlyHint ?? null,
    destructive: tool.annotations?.destructiveHint ?? null,
  };
}

/**
 * Optional AI review of the server's definitions. Advisory only: its findings are shown
 * separately and never change the score, so scores stay reproducible without an AI.
 */
export const aiReviewSchema = z.object({
  status: z.enum(["completed", "skipped", "unavailable"]),
  /** Model that produced the review (may be a fallback model). */
  model: z.string().nullable(),
  summary: z.string().nullable(),
  /** Why the review was skipped or unavailable. */
  reason: z.string().nullable(),
  findings: z.array(findingSchema),
});

export type AiReview = z.infer<typeof aiReviewSchema>;

/** Public, versioned report format shared by the CLI, API and web app. */
export const reportSchema = z.object({
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  scoringVersion: z.string(),
  target: z.string(),
  transport: z.enum(["streamable-http", "sse", "stdio"]),
  scannedAt: z.iso.datetime(),
  durationMs: z.number().int().nonnegative(),
  server: z.object({
    name: z.string().nullable(),
    version: z.string().nullable(),
    protocolVersion: z.string().nullable(),
    toolCount: z.number().int().nonnegative(),
    resourceCount: z.number().int().nonnegative(),
    promptCount: z.number().int().nonnegative(),
  }),
  /** Hash of tool, resource and prompt definitions; equal hashes mean nothing changed. */
  definitionsHash: z.string(),
  score: z.object({
    overall: z.number().int().min(0).max(100),
    grade: z.enum(["A", "B", "C", "D", "F"]),
    categories: z.record(category, z.number().int().min(0).max(100)),
  }),
  tools: z.array(toolSummarySchema),
  findings: z.array(findingSchema),
  rulesRun: z.array(z.string()),
  aiReview: aiReviewSchema.optional(),
});

export type Report = z.infer<typeof reportSchema>;
