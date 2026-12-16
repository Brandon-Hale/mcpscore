import { describe, expect, it } from "vitest";
import { isScanId, isServerId, normaliseServerUrl, serverIdFor, ValidationError } from "../src/lib/validate.js";

describe("normaliseServerUrl", () => {
  it("lowercases the host and strips the fragment", () => {
    expect(normaliseServerUrl("https://Example.COM/mcp#x")).toBe("https://example.com/mcp");
  });

  it("accepts a bare domain as https", () => {
    expect(normaliseServerUrl("mcp.example.com")).toBe("https://mcp.example.com/");
    expect(normaliseServerUrl("  example.com/v1/mcp ")).toBe("https://example.com/v1/mcp");
  });

  it("allows plain-http localhost only when asked", () => {
    expect(normaliseServerUrl("localhost:4100/good/mcp", { allowHttp: true })).toBe("http://localhost:4100/good/mcp");
    expect(() => normaliseServerUrl("localhost:4100/good/mcp")).toThrow(ValidationError);
  });

  it.each(["http://example.com/mcp", "ftp://example.com", "not a url", "weather", "https://user:pass@example.com/mcp", "https://example.com/mcp?api_key=secret"])("rejects %s", (url) => {
    expect(() => normaliseServerUrl(url)).toThrow(ValidationError);
  });
});

describe("ids", () => {
  it("maps equivalent URLs to the same server id", () => {
    const a = serverIdFor(normaliseServerUrl("https://EXAMPLE.com/mcp"));
    const b = serverIdFor(normaliseServerUrl("https://example.com/mcp#top"));
    expect(a).toBe(b);
    expect(isServerId(a)).toBe(true);
  });

  it("validates scan ids", () => {
    expect(isScanId(crypto.randomUUID())).toBe(true);
    expect(isScanId("../../etc/passwd")).toBe(false);
    expect(isScanId(undefined)).toBe(false);
  });
});
