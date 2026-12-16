import { BlockedAddressError } from "./ssrf.js";

export type ScanErrorCode = "auth_required" | "blocked_address" | "unreachable" | "timeout" | "not_mcp" | "unknown";

export interface ScanError {
  code: ScanErrorCode;
  message: string;
}

const MESSAGES: Record<ScanErrorCode, string> = {
  auth_required: "This server requires authentication. Scanning servers that need sign-in is not supported yet.",
  blocked_address: "This address points to a private or internal network, which cannot be scanned.",
  unreachable: "Could not connect to this server. Check the URL and that the server is online.",
  timeout: "The server took too long to respond.",
  not_mcp: "The server responded, but not as an MCP server. Check that the URL is the MCP endpoint (often ending in /mcp).",
  unknown: "The scan failed unexpectedly.",
};

const NETWORK_CODES = new Set(["ENOTFOUND", "ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "CERT_HAS_EXPIRED", "DEPTH_ZERO_SELF_SIGNED_CERT", "ERR_TLS_CERT_ALTNAME_INVALID"]);
/** MCP JSON-RPC code for a request timeout. */
const MCP_REQUEST_TIMEOUT = -32001;

/** Maps any scan failure to a stable code the website can show a helpful message for. */
export function classifyScanError(error: unknown): ScanError {
  const code = classify(error);
  return { code, message: MESSAGES[code] };
}

function classify(error: unknown): ScanErrorCode {
  for (const e of causeChain(error)) {
    if (e instanceof BlockedAddressError) return "blocked_address";
    if (!(e instanceof Error)) continue;
    if (e.name === "UnauthorizedError") return "auth_required";

    const code = (e as { code?: unknown }).code;
    if (typeof code === "number") {
      if (code === 401 || code === 403) return "auth_required";
      if (code === MCP_REQUEST_TIMEOUT) return "timeout";
      if (code >= 400 && code < 600) return "not_mcp";
    }
    if (typeof code === "string" && NETWORK_CODES.has(code)) return "unreachable";
    if (e.name === "TimeoutError" || e.name === "AbortError") return "timeout";
    if (e.name === "ZodError" || e.name === "SyntaxError") return "not_mcp";
  }
  return "unknown";
}

function* causeChain(error: unknown): Generator<unknown> {
  const seen = new Set<unknown>();
  let current = error;
  while (current !== undefined && current !== null && !seen.has(current)) {
    seen.add(current);
    yield current;
    current = current instanceof Error ? current.cause : undefined;
  }
}
