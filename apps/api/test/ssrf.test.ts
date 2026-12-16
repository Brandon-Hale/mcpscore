import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { scan } from "@mcpscore/core";
import { BlockedAddressError, isBlockedAddress, safeFetch } from "../src/lib/ssrf.js";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "64:ff9b::a00:1", "not-an-ip",
  ])("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });
});

describe("safeFetch", () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createServer((_req, res) => res.end("reachable"));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const rootCause = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (error) {
      let current: unknown = error;
      while (current instanceof Error && current.cause) current = current.cause;
      return current;
    }
    throw new Error("expected request to fail");
  };

  it("refuses IP-literal loopback URLs", async () => {
    expect(await rootCause(safeFetch(`http://127.0.0.1:${port}/`))).toBeInstanceOf(BlockedAddressError);
  });

  it("refuses hostnames that resolve to loopback", async () => {
    expect(await rootCause(safeFetch(`http://localhost:${port}/`))).toBeInstanceOf(BlockedAddressError);
  });

  it("refuses the cloud metadata endpoint", async () => {
    expect(await rootCause(safeFetch("http://169.254.169.254/latest/meta-data/"))).toBeInstanceOf(BlockedAddressError);
  });

  it("makes a full scan fail instead of reaching an internal server", async () => {
    await expect(scan({ type: "http", url: `http://localhost:${port}/mcp` }, { fetch: safeFetch, requestTimeoutMs: 5000 })).rejects.toThrow();
  });
});
