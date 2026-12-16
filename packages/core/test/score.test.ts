import { describe, expect, it } from "vitest";
import { score } from "../src/score.js";
import type { Finding } from "../src/types.js";

const f = (overrides: Partial<Finding>): Finding => ({
  ruleId: "r",
  category: "quality",
  severity: "warn",
  message: "m",
  ...overrides,
});

describe("score", () => {
  it("gives a perfect score with no findings", () => {
    expect(score([])).toEqual({
      overall: 100,
      grade: "A",
      categories: { quality: 100, security: 100, performance: 100, compliance: 100 },
    });
  });

  it("caps the penalty from a single rule", () => {
    const findings = Array.from({ length: 10 }, () => f({ ruleId: "noisy", severity: "error" }));
    expect(score(findings).categories.quality).toBe(70);
  });

  it("weights security most heavily", () => {
    const security = score([f({ ruleId: "a", category: "security", severity: "warn" })]).overall;
    const performance = score([f({ ruleId: "a", category: "performance", severity: "warn" })]).overall;
    expect(security).toBeLessThan(performance);
  });

  it("fails any server with a security error", () => {
    const result = score([f({ ruleId: "security/injection-pattern", category: "security", severity: "error" })]);
    expect(result.overall).toBe(49);
    expect(result.grade).toBe("F");
  });

  it("never drops a category below zero", () => {
    const findings = Array.from({ length: 10 }, (_, i) => f({ ruleId: `r${i}`, severity: "error" }));
    expect(score(findings).categories.quality).toBe(0);
  });
});
