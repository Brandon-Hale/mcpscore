import type { Implementation, Prompt, Resource, ServerCapabilities, Tool } from "@modelcontextprotocol/sdk/types.js";

export type Category = "quality" | "security" | "performance" | "compliance";
export type Severity = "info" | "warn" | "error";
export type RuleKind = "static" | "dynamic" | "ai";

export const CATEGORIES: readonly Category[] = ["quality", "security", "performance", "compliance"];

/** Everything learned about a server during discovery. Rules only ever read this. */
export interface ServerSnapshot {
  serverInfo: Implementation | null;
  protocolVersion: string | null;
  capabilities: ServerCapabilities | null;
  instructions: string | null;
  tools: Tool[];
  resources: Resource[];
  prompts: Prompt[];
  /** Optional lists that the server declared but failed to return. */
  listErrors: Partial<Record<"resources" | "prompts", string>>;
  timings: {
    connectMs: number;
    listToolsMs: number | null;
  };
}

export interface Finding {
  ruleId: string;
  category: Category;
  severity: Severity;
  message: string;
  /** Name of the tool, resource or prompt the finding refers to, if any. */
  target?: string;
}

export interface ScanContext {
  readonly snapshot: ServerSnapshot;
}

/** Human-facing documentation for a rule, shown on report and rules pages. */
export interface RuleInfo {
  id: string;
  title: string;
  category: Category;
  severity: Severity;
  kind: RuleKind;
  /** What the rule checks. */
  description: string;
  /** Why it matters. */
  rationale: string;
  /** How to fix it. */
  remediation: string;
}

export interface Rule extends RuleInfo {
  run(ctx: ScanContext): Finding[] | Promise<Finding[]>;
}
