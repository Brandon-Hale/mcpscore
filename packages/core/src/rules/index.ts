import type { Rule, RuleInfo } from "../types.js";
import { aiRules } from "./ai.js";
import { complianceRules } from "./compliance.js";
import { performanceRules } from "./performance.js";
import { qualityRules } from "./quality.js";
import { securityRules } from "./security.js";

export const defaultRules: readonly Rule[] = [...qualityRules, ...complianceRules, ...securityRules, ...performanceRules];

/** Documentation for every default rule and every AI check, without the executable part. */
export function ruleCatalogue(rules: readonly Rule[] = defaultRules, extra: readonly RuleInfo[] = aiRules): RuleInfo[] {
  const documented = rules.map(({ id, title, category, severity, kind, description, rationale, remediation }) => ({
    id,
    title,
    category,
    severity,
    kind,
    description,
    rationale,
    remediation,
  }));
  return [...documented, ...extra];
}

export * from "./ai.js";
export * from "./compliance.js";
export * from "./performance.js";
export * from "./quality.js";
export * from "./security.js";
