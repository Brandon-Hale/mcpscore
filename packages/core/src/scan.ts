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
  /** Recorded in the report; set automatically by `scan`. */
  transportKind?: Report["transport"];
}

/** Connects to a target, collects its metadata and evaluates every rule. */
export async function scan(target: ScanTarget, options: ScanOptions = {}): Promise<Report> {
  const transport = target.type === "http" ? (target.transport ?? "streamable-http") : "stdio";
  return scanTransport(createTransport(target, options), describeTarget(target), { ...options, transportKind: transport });
}

/**
 * Tries each target in order and returns the first successful scan. Moves on only when an
 * endpoint answers but is not MCP (e.g. 404, wrong content type). Stops at once when the host
 * is unreachable, needs authentication, or time runs out, because other paths on the same
 * host would fail the same way. All attempts share one deadline.
 */
export async function scanFirstReachable(targets: readonly ScanTarget[], options: ScanOptions = {}): Promise<Report> {
  if (targets.length === 0) throw new Error("No targets to scan.");
  const deadline = AbortSignal.timeout(options.deadlineMs ?? 60_000);
  let lastError: unknown;
  for (const target of targets) {
    try {
      return await scan(target, { ...options, signal: options.signal ? AbortSignal.any([deadline, options.signal]) : deadline });
    } catch (error) {
      lastError = error;
      if (deadline.aborted || !isWrongEndpoint(error)) throw error;
    }
  }
  throw lastError;
}

function isWrongEndpoint(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e instanceof Error && depth < 10; e = e.cause, depth++) {
    const code = (e as { code?: unknown }).code;
    if (e.name === "UnauthorizedError" || code === 401 || code === 403) return false; // server exists, needs auth
    if (typeof code === "string") return false; // network error (ENOTFOUND, ECONNREFUSED, ...)
    if (e.name === "TimeoutError" || e.name === "AbortError" || e.name === "BlockedAddressError") return false;
  }
  return true;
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
    transport: options.transportKind ?? "streamable-http",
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
