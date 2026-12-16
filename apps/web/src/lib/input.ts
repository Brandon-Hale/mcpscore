export type InputKind = "empty" | "address" | "search";

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
/** A host with at least one dot, optional port and path, and no spaces: example.com, mcp.example.com/v1 */
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i;
const LOCALHOST = /^(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i;

/** Decides whether the scan box holds something to scan directly or a name to search for. */
export function classifyInput(raw: string): InputKind {
  const value = raw.trim();
  if (value === "") return "empty";
  if (SCHEME.test(value) || DOMAIN.test(value) || LOCALHOST.test(value)) return "address";
  return "search";
}
