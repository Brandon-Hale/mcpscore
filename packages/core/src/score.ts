import { CATEGORIES, type Category, type Finding, type Severity } from "./types.js";

/**
 * Bump when scoring changes, so old reports keep the score they were given
 * and badges never change silently.
 */
export const SCORING_VERSION = "1";

const PENALTY: Record<Severity, number> = { error: 15, warn: 5, info: 1 };
/** One noisy rule cannot sink a category on its own. */
const MAX_PENALTY_PER_RULE = 30;
const WEIGHTS: Record<Category, number> = { security: 0.35, quality: 0.3, compliance: 0.2, performance: 0.15 };
/** A server with any security error cannot pass, however good the rest of it is. */
const SECURITY_ERROR_CAP = 49;

export type Grade = "A" | "B" | "C" | "D" | "F";

export interface ScoreResult {
  overall: number;
  grade: Grade;
  categories: Record<Category, number>;
}

export function score(findings: readonly Finding[]): ScoreResult {
  const penaltyByRule = new Map<string, { category: Category; penalty: number }>();
  for (const f of findings) {
    const entry = penaltyByRule.get(f.ruleId) ?? { category: f.category, penalty: 0 };
    entry.penalty = Math.min(MAX_PENALTY_PER_RULE, entry.penalty + PENALTY[f.severity]);
    penaltyByRule.set(f.ruleId, entry);
  }

  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, 100])) as Record<Category, number>;
  for (const { category, penalty } of penaltyByRule.values()) {
    categories[category] = Math.max(0, categories[category] - penalty);
  }

  const weighted = Math.round(CATEGORIES.reduce((sum, c) => sum + categories[c] * WEIGHTS[c], 0));
  const hasSecurityError = findings.some((f) => f.category === "security" && f.severity === "error");
  const overall = hasSecurityError ? Math.min(weighted, SECURITY_ERROR_CAP) : weighted;
  return { overall, grade: toGrade(overall), categories };
}

function toGrade(value: number): Grade {
  if (value >= 90) return "A";
  if (value >= 80) return "B";
  if (value >= 70) return "C";
  if (value >= 60) return "D";
  return "F";
}
