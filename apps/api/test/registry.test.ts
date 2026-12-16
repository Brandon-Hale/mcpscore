import { describe, expect, it } from "vitest";
import { parseRegistryResponse, searchRegistry } from "../src/lib/registry.js";

const official = (meta: Record<string, unknown>) => ({ "io.modelcontextprotocol.registry/official": meta });
const entry = (name: string, remotes: unknown[], meta: Record<string, unknown> = { status: "active", isLatest: true }, extra: Record<string, unknown> = {}) => ({
  server: { name, description: `${name} server`, version: "1.0.0", remotes, ...extra },
  _meta: official(meta),
});

const body = {
  servers: [
    entry("good", [{ type: "streamable-http", url: "https://good.example.com/mcp" }], undefined, {
      title: "Good",
      icons: [{ src: "http://insecure.example/icon.png" }, { src: "https://good.example.com/icon.svg" }],
      websiteUrl: "https://good.example.com",
    }),
    entry("keyed", [{ type: "streamable-http", url: "https://keyed.example.com/mcp", headers: [{ name: "Authorization", isRequired: true }] }]),
    entry("templated", [{ type: "streamable-http", url: "https://{region}.example.com/mcp" }]),
    entry("legacy", [{ type: "sse", url: "https://legacy.example.com/sse" }]),
    entry("deprecated", [{ type: "streamable-http", url: "https://old.example.com/mcp" }], { status: "deprecated" }),
    entry("old-version", [{ type: "streamable-http", url: "https://v0.example.com/mcp" }], { status: "active", isLatest: false }),
    entry("good", [{ type: "streamable-http", url: "https://duplicate.example.com/mcp" }]),
    entry("package-only", []),
    { server: { description: "missing name" } },
    "not even an object",
  ],
  metadata: { count: 10 },
};

describe("parseRegistryResponse", () => {
  const results = parseRegistryResponse(body);
  const byName = Object.fromEntries(results.map((r) => [r.name, r]));

  it("keeps active, latest servers with remotes, once each", () => {
    expect(results.map((r) => r.name)).toEqual(["good", "keyed", "templated", "legacy"]);
  });

  it("maps display fields and keeps only https icons", () => {
    expect(byName.good).toMatchObject({ title: "Good", iconUrl: "https://good.example.com/icon.svg", websiteUrl: "https://good.example.com" });
  });

  it("marks remotes that need a key or configuration", () => {
    expect(byName.good?.remotes[0]).toMatchObject({ requiresAuth: false, scannable: true });
    expect(byName.keyed?.remotes[0]).toMatchObject({ requiresAuth: true, scannable: true });
    expect(byName.templated?.remotes[0]).toMatchObject({ scannable: false });
    expect(byName.legacy?.remotes[0]).toMatchObject({ type: "sse", scannable: true });
  });

  it("rejects a response that is not a server list", () => {
    expect(() => parseRegistryResponse({ unexpected: true })).toThrow();
  });
});

describe("searchRegistry", () => {
  it("queries the latest versions and reports HTTP errors", async () => {
    let requested = "";
    const ok = (async (url: URL) => {
      requested = url.toString();
      return new Response(JSON.stringify(body));
    }) as unknown as typeof fetch;
    await searchRegistry("weather", { fetchImpl: ok, limit: 5 });
    expect(requested).toBe("https://registry.modelcontextprotocol.io/v0/servers?search=weather&version=latest&limit=5");

    const failing = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    await expect(searchRegistry("weather", { fetchImpl: failing })).rejects.toThrow("503");
  });
});
