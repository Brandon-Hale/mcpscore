import { createHash } from "node:crypto";
import { z } from "zod";

const MAX_URL_LENGTH = 2048;

export const submitScanSchema = z.object({
  url: z.string().trim().min(1).max(MAX_URL_LENGTH),
});

export class ValidationError extends Error {}

export const searchQuerySchema = z.string().trim().min(2).max(100);

/**
 * Normalises a submitted server address so equivalent inputs map to the same server.
 * Accepts a full URL or a bare domain (assumed https). The scanner later tries the usual
 * endpoints when no path is given. Only https is accepted in production, so the hosted
 * scanner cannot be used to probe plain-HTTP services.
 */
export function normaliseServerUrl(raw: string, options: { allowHttp?: boolean } = {}): string {
  const trimmed = raw.trim();
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed);
  const withScheme = hasScheme ? trimmed : `${options.allowHttp && isLocal ? "http" : "https"}://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new ValidationError("Enter a URL or domain, for example mcp.example.com.");
  }
  const allowed = options.allowHttp ? ["https:", "http:"] : ["https:"];
  if (!allowed.includes(url.protocol)) throw new ValidationError("Only https:// URLs can be scanned.");
  if (url.username || url.password) throw new ValidationError("URLs must not contain credentials.");
  // Reports are public, and query strings often carry API keys.
  if (url.search) throw new ValidationError("Remove the query string (?...) from the URL. Reports are public, so URLs must not contain keys or tokens.");
  if (!url.hostname.includes(".") && !(options.allowHttp && url.hostname === "localhost")) {
    throw new ValidationError("Enter a full domain, for example mcp.example.com.");
  }
  url.hash = "";
  return url.toString();
}

/** Stable, URL-safe id derived from the normalised URL. */
export function serverIdFor(normalisedUrl: string): string {
  return createHash("sha256").update(normalisedUrl).digest("base64url").slice(0, 22);
}

const SCAN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SERVER_ID = /^[A-Za-z0-9_-]{22}$/;

export const isScanId = (value: string | undefined): value is string => !!value && SCAN_ID.test(value);
export const isServerId = (value: string | undefined): value is string => !!value && SERVER_ID.test(value);
