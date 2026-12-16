import { createHash } from "node:crypto";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { createTransport, describeTarget, type ScanTarget, type TransportOptions } from "./connect.js";
import { discover, type DiscoverOptions } from "./discover.js";
import { REPORT_SCHEMA_VERSION, summariseTool, type Report } from "./report.js";
import { defaultRules } from "./rules/index.js";
import { SCORING_VERSION, score } from "./score.js";
import type { Finding, Rule, ServerSnapshot } from "./types.js";

export interface ScanOptions extends TransportOptions, DiscoverOptions {
  rules?: readonly Rule[];
}

/** Connects to a target, collects its metadata and evaluates every rule. */
export async function scan(target: ScanTarget, options: ScanOptions = {}): Promise<Report> {
  return scanTransport(createTransport(target, options), describeTarget(target), options);
}

/** Same as `scan`, for callers that build their own transport (tests, custom sandboxes). */
export async function scanTransport(transport: Transport, targetLabel: string, options: ScanOptions = {}): Promise<Report> {
  const startedAt = new Date();
  const snapshot = await discover(transport, options);
  const rules = options.rules ?? defaultRules;
  const findings = await evaluate(snapshot, rules);

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    scoringVersion: SCORING_VERSION,
    target: targetLabel,
    scannedAt: startedAt.toISOString(),
    durationMs: Date.now() - startedAt.getTime(),
    server: {
      name: snapshot.serverInfo?.name ?? null,
      version: snapshot.serverInfo?.version ?? null,
      protocolVersion: snapshot.protocolVersion,
      toolCount: snapshot.tools.length,
      resourceCount: snapshot.resources.length,
      promptCount: snapshot.prompts.length,
    },
    definitionsHash: hashDefinitions(snapshot),
    score: score(findings),
    tools: snapshot.tools.map(summariseTool),
    findings,
    rulesRun: rules.map((rule) => rule.id),
  };
}

/** Runs rules against a snapshot. A failing rule becomes an info finding instead of failing the scan. */
export async function evaluate(snapshot: ServerSnapshot, rules: readonly Rule[]): Promise<Finding[]> {
  const ctx = { snapshot };
  const results = await Promise.all(
    rules.map(async (rule): Promise<Finding[]> => {
      try {
        return await rule.run(ctx);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return [{ ruleId: rule.id, category: rule.category, severity: "info", message: `Rule could not run: ${reason}` }];
      }
    }),
  );
  return results.flat();
}

export function hashDefinitions(snapshot: Pick<ServerSnapshot, "tools" | "resources" | "prompts">): string {
  const canonical = stableStringify({ tools: snapshot.tools, resources: snapshot.resources, prompts: snapshot.prompts });
  return createHash("sha256").update(canonical).digest("hex");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
