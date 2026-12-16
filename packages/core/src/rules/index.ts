import type { Rule, RuleInfo } from "../types.js";
import { complianceRules } from "./compliance.js";
import { performanceRules } from "./performance.js";
import { qualityRules } from "./quality.js";
import { securityRules } from "./security.js";

export const defaultRules: readonly Rule[] = [...qualityRules, ...complianceRules, ...securityRules, ...performanceRules];

/** Documentation for every default rule, without the executable part. */
export function ruleCatalogue(rules: readonly Rule[] = defaultRules): RuleInfo[] {
  return rules.map(({ id, title, category, severity, kind, description, rationale, remediation }) => ({
    id,
    title,
    category,
    severity,
    kind,
    description,
    rationale,
    remediation,
  }));
}

export * from "./compliance.js";
export * from "./performance.js";
export * from "./quality.js";
export * from "./security.js";
