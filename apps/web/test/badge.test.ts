import { describe, expect, it } from "vitest";
import { renderBadge } from "../src/lib/badge";

describe("renderBadge", () => {
  it("shows the score and grade in the grade colour", () => {
    const svg = renderBadge({ score: 87, grade: "B" });
    expect(svg).toContain("87 · B");
    expect(svg).toContain("#5E8C31");
    expect(svg.startsWith("<svg")).toBe(true);
  });

  it("shows a neutral badge for unknown servers", () => {
    expect(renderBadge(null)).toContain("not scanned");
  });
});
