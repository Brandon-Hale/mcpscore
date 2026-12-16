import { describe, expect, it } from "vitest";
import { isReusable } from "../src/handlers/submit-scan.js";

const now = Date.parse("2026-12-16T12:00:00Z");
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

describe("isReusable", () => {
  it("reuses a scan that is actively running", () => {
    expect(isReusable({ status: "running", createdAt: ago(30), updatedAt: ago(30) }, now)).toBe(true);
  });

  it("does not reuse an abandoned in-progress scan", () => {
    expect(isReusable({ status: "queued", createdAt: ago(900), updatedAt: ago(900) }, now)).toBe(false);
    expect(isReusable({ status: "running", createdAt: ago(900), updatedAt: ago(400) }, now)).toBe(false);
  });

  it("reuses recent finished scans only", () => {
    expect(isReusable({ status: "done", createdAt: ago(60), updatedAt: ago(55) }, now)).toBe(true);
    expect(isReusable({ status: "done", createdAt: ago(3600), updatedAt: ago(3590) }, now)).toBe(false);
  });

  it("never reuses failed scans", () => {
    expect(isReusable({ status: "failed", createdAt: ago(10), updatedAt: ago(5) }, now)).toBe(false);
  });
});
