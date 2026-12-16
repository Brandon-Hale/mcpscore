export type Grade = "A" | "B" | "C" | "D" | "F";
export type Severity = "error" | "warn" | "info";
export type Category = "security" | "quality" | "compliance" | "performance";

export const GRADE_COLOURS: Record<Grade, string> = {
  A: "#2E7D4F",
  B: "#5E8C31",
  C: "#B7791F",
  D: "#C2611F",
  F: "#B3261E",
};

export function gradeFor(score: number): Grade {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export const CATEGORY_LABELS: Record<Category, string> = {
  security: "Security",
  quality: "Quality",
  compliance: "Compliance",
  performance: "Performance",
};

/** Display order: security first, because it can fail a server on its own. */
export const CATEGORY_ORDER: Category[] = ["security", "quality", "compliance", "performance"];

export const SEVERITY_LABELS: Record<Severity, string> = { error: "Error", warn: "Warning", info: "Info" };
export const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
