import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FetchLike, Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

export type ScanTarget =
  | { type: "http"; url: string; headers?: Record<string, string> }
  | { type: "stdio"; command: string; args?: string[]; env?: Record<string, string>; cwd?: string };

export interface TransportOptions {
  /** Custom fetch for HTTP targets, e.g. one that blocks private network addresses. */
  fetch?: FetchLike;
}

export function createTransport(target: ScanTarget, options: TransportOptions = {}): Transport {
  switch (target.type) {
    case "http": {
      const url = new URL(target.url);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error(`Unsupported URL protocol: ${url.protocol}`);
      }
      return new StreamableHTTPClientTransport(url, {
        fetch: options.fetch,
        requestInit: target.headers ? { headers: target.headers } : undefined,
        reconnectionOptions: {
          maxRetries: 0,
          initialReconnectionDelay: 1000,
          maxReconnectionDelay: 1000,
          reconnectionDelayGrowFactor: 1,
        },
      });
    }
    case "stdio":
      return new StdioClientTransport({
        command: target.command,
        args: target.args,
        env: target.env,
        cwd: target.cwd,
        stderr: "ignore",
      });
  }
}

export function describeTarget(target: ScanTarget): string {
  return target.type === "http" ? target.url : [target.command, ...(target.args ?? [])].join(" ");
}
