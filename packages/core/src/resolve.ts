import type { HttpTransportKind, ScanTarget } from "./connect.js";

export class InvalidTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTargetError";
  }
}

/**
 * Turns what a person typed (a full URL, a domain, or a URL without a path) into the
 * endpoints worth trying, most likely first. Bare domains default to https.
 */
export function candidateTargets(input: string): Extract<ScanTarget, { type: "http" }>[] {
  const trimmed = input.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new InvalidTargetError("Not a valid URL or domain.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new InvalidTargetError(`Unsupported URL protocol: ${url.protocol}`);
  }
  url.hash = "";

  const at = (path: string, transport: HttpTransportKind) => {
    const candidate = new URL(url);
    candidate.pathname = path;
    return { type: "http" as const, url: candidate.toString(), transport };
  };

  const path = url.pathname.replace(/\/+$/, "");
  if (path === "") {
    // No path given: try the conventional endpoints.
    return [at("/mcp", "streamable-http"), at("/", "streamable-http"), at("/sse", "sse")];
  }
  if (path.endsWith("/sse")) {
    return [at(url.pathname, "sse"), at(url.pathname, "streamable-http")];
  }
  return [at(url.pathname, "streamable-http"), at(url.pathname, "sse")];
}
