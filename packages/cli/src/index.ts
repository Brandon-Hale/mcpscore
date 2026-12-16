#!/usr/bin/env node
import { parseArgs } from "node:util";
import { scan, type Report, type ScanTarget } from "@mcpscore/core";
import { formatReport } from "./format.js";

const USAGE = `Usage:
  mcpscore <url>                       Scan a remote MCP server (Streamable HTTP)
  mcpscore -- <command> [args...]      Scan a local MCP server over stdio

Options:
  --json             Print the full report as JSON
  --min-score <n>    Exit with code 1 if the score is below n (for CI)
  --timeout <ms>     Per-request timeout (default 15000)
  -h, --help         Show this help

Note: stdio scans run the given command on this machine. Only scan servers you trust.`;

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      "min-score": { type: "string" },
      timeout: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help || positionals.length === 0) {
    console.log(USAGE);
    return values.help ? 0 : 2;
  }

  const minScore = parsePositiveInt(values["min-score"], "--min-score");
  const timeout = parsePositiveInt(values.timeout, "--timeout");
  const target = toTarget(positionals);

  let report: Report;
  try {
    report = await scan(target, { requestTimeoutMs: timeout });
  } catch (error) {
    console.error(`Scan failed: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  console.log(values.json ? JSON.stringify(report, null, 2) : formatReport(report));
  return minScore !== undefined && report.score.overall < minScore ? 1 : 0;
}

function toTarget([first, ...rest]: string[]): ScanTarget {
  if (first && /^https?:\/\//i.test(first) && rest.length === 0) return { type: "http", url: first };
  if (!first) throw new UsageError("Missing target.");
  return { type: "stdio", command: first, args: rest };
}

function parsePositiveInt(raw: string | undefined, flag: string): number | undefined {
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new UsageError(`${flag} must be a non-negative integer.`);
  return value;
}

class UsageError extends Error {}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof UsageError ? `${error.message}\n\n${USAGE}` : error);
    process.exit(2);
  },
);
