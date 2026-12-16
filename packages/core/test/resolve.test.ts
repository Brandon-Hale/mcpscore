import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { candidateTargets, InvalidTargetError } from "../src/resolve.js";
import { scanFirstReachable } from "../src/scan.js";
import { startSseServer, startStreamableServer, type RunningServer } from "./http-servers.js";

describe("candidateTargets", () => {
  it("tries conventional endpoints for a bare domain, defaulting to https", () => {
    expect(candidateTargets("mcp.example.com")).toEqual([
      { type: "http", url: "https://mcp.example.com/mcp", transport: "streamable-http" },
      { type: "http", url: "https://mcp.example.com/", transport: "streamable-http" },
      { type: "http", url: "https://mcp.example.com/sse", transport: "sse" },
    ]);
  });

  it("uses a given path first, then the legacy transport at the same path", () => {
    expect(candidateTargets("https://example.com/v1/mcp").map((t) => [t.url, t.transport])).toEqual([
      ["https://example.com/v1/mcp", "streamable-http"],
      ["https://example.com/v1/mcp", "sse"],
    ]);
  });

  it("prefers SSE for paths ending in /sse", () => {
    expect(candidateTargets("https://example.com/sse")[0]?.transport).toBe("sse");
  });

  it.each(["", "   ", "ftp://example.com", "https://"])("rejects %j", (input) => {
    expect(() => candidateTargets(input)).toThrow(InvalidTargetError);
  });
});

describe("scanFirstReachable", () => {
  let streamable: RunningServer;
  let sse: RunningServer;

  beforeAll(async () => {
    [streamable, sse] = await Promise.all([startStreamableServer(), startSseServer()]);
  });
  afterAll(async () => {
    await Promise.all([streamable.close(), sse.close()]);
  });

  it("finds a Streamable HTTP server at /mcp from just the host", async () => {
    const report = await scanFirstReachable(candidateTargets(streamable.baseUrl));
    expect(report.target).toBe(`${streamable.baseUrl}/mcp`);
    expect(report.transport).toBe("streamable-http");
    expect(report.server.toolCount).toBe(1);
  });

  it("falls back to the legacy SSE transport", async () => {
    const report = await scanFirstReachable(candidateTargets(sse.baseUrl));
    expect(report.target).toBe(`${sse.baseUrl}/sse`);
    expect(report.transport).toBe("sse");
    expect(report.score.overall).toBe(100);
  });

  it("stops at the first attempt when the host refuses connections", async () => {
    const started = Date.now();
    await expect(scanFirstReachable(candidateTargets("http://127.0.0.1:1"))).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("fails with the last error when no path is an MCP server", async () => {
    await expect(scanFirstReachable(candidateTargets(`${streamable.baseUrl}/nothing-here`), { deadlineMs: 10_000 })).rejects.toThrow();
  });
});
