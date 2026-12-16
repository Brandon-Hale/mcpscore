import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, buildConnector, fetch as undiciFetch } from "undici";
import type { FetchLike } from "@mcpscore/core";

/** Address ranges a public scanner must never connect to (private, loopback, link-local, metadata, etc.). */
const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64 can reach internal IPv4
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

export class BlockedAddressError extends Error {
  constructor(readonly address: string) {
    super(`Refusing to connect to non-public address ${address}`);
    this.name = "BlockedAddressError";
  }
}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  if (family === 4) return blocked.check(address, "ipv4");
  // IPv4-mapped IPv6 (::ffff:a.b.c.d) is judged by its embedded IPv4 address. A mapped-range
  // rule cannot be used: BlockList also applies such rules to plain IPv4 checks.
  const mapped = embeddedIPv4(address);
  return mapped ? blocked.check(mapped, "ipv4") : blocked.check(address, "ipv6");
}

function embeddedIPv4(ipv6: string): string | null {
  // The URL parser canonicalises IPv6, e.g. ::ffff:127.0.0.1 becomes [::ffff:7f00:1].
  const canonical = new URL(`http://[${ipv6}]`).hostname.slice(1, -1);
  const match = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
  if (!match) return null;
  const high = parseInt(match[1]!, 16);
  const low = parseInt(match[2]!, 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

/** DNS lookup that fails if any resolved address is non-public, defeating DNS rebinding. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, "", 0);
    const bad = addresses.find((a) => isBlockedAddress(a.address));
    if (bad || addresses.length === 0) {
      return callback(new BlockedAddressError(bad?.address ?? hostname), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
};

const CONNECT_TIMEOUT_MS = 10_000;
const baseConnector = buildConnector({ lookup: safeLookup, timeout: CONNECT_TIMEOUT_MS });

/**
 * Every connection, including redirects, passes through this connector, so IP-literal
 * hosts (which skip DNS lookup) are checked here too.
 */
const agent = new Agent({
  connect(options, callback) {
    const host = options.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && isBlockedAddress(host)) {
      callback(new BlockedAddressError(host), null);
      return;
    }
    baseConnector(options, callback);
  },
});

export const safeFetch: FetchLike = (url, init) =>
  undiciFetch(url, { ...(init as Parameters<typeof undiciFetch>[1]), dispatcher: agent }) as unknown as Promise<Response>;
