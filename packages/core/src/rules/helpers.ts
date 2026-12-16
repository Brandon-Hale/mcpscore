import type { Finding, Rule } from "../types.js";

/** Builds a finding pre-filled with the rule's id, category and default severity. */
export function finding(rule: Rule, message: string, overrides: Partial<Pick<Finding, "severity" | "target">> = {}): Finding {
  return {
    ruleId: rule.id,
    category: rule.category,
    severity: overrides.severity ?? rule.severity,
    message,
    ...(overrides.target !== undefined && { target: overrides.target }),
  };
}

export function schemaProperties(schema: unknown): Record<string, unknown> {
  if (typeof schema !== "object" || schema === null) return {};
  const properties = (schema as { properties?: unknown }).properties;
  return typeof properties === "object" && properties !== null ? (properties as Record<string, unknown>) : {};
}
