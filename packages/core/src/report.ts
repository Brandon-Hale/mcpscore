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

/** Public, versioned report format shared by the CLI, API and web app. */
export const reportSchema = z.object({
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  scoringVersion: z.string(),
  target: z.string(),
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
  findings: z.array(findingSchema),
  rulesRun: z.array(z.string()),
});

export type Report = z.infer<typeof reportSchema>;
