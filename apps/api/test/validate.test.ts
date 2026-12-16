import { describe, expect, it } from "vitest";
import { isScanId, isServerId, normaliseServerUrl, serverIdFor, ValidationError } from "../src/lib/validate.js";

describe("normaliseServerUrl", () => {
  it("lowercases the host and strips the fragment", () => {
    expect(normaliseServerUrl("https://Example.COM/mcp#x")).toBe("https://example.com/mcp");
  });

  it.each(["http://example.com/mcp", "ftp://example.com", "not a url", "https://user:pass@example.com/mcp", "https://example.com/mcp?api_key=secret"])("rejects %s", (url) => {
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
