import type { Finding, Report } from "@mcpscore/core";

const useColour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number) => (text: string) => (useColour ? `\x1b[${code}m${text}\x1b[0m` : text);
const red = paint(31);
const yellow = paint(33);
const green = paint(32);
const dim = paint(2);
const bold = paint(1);

const SEVERITY_ORDER: Record<Finding["severity"], number> = { error: 0, warn: 1, info: 2 };
const SEVERITY_LABEL: Record<Finding["severity"], string> = { error: red("error"), warn: yellow("warn "), info: dim("info ") };

export function formatReport(report: Report): string {
  const { score, server } = report;
  const gradeColour = score.overall >= 80 ? green : score.overall >= 60 ? yellow : red;
  const lines = [
    "",
    `${bold(server.name ?? report.target)} ${dim(server.version ?? "")}`,
    dim(`${server.toolCount} tools, ${server.resourceCount} resources, ${server.promptCount} prompts, protocol ${server.protocolVersion ?? "unknown"}`),
    "",
    `  Score  ${gradeColour(bold(`${score.overall}/100 (${score.grade})`))}`,
    ...Object.entries(score.categories).map(([name, value]) => `  ${name.padEnd(12)} ${String(value).padStart(3)}`),
    "",
  ];

  if (report.findings.length === 0) {
    lines.push(green("  No issues found."));
  } else {
    const sorted = [...report.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    for (const f of sorted) lines.push(`  ${SEVERITY_LABEL[f.severity]}  ${f.message} ${dim(f.ruleId)}`);
  }

  lines.push("", dim(`Scanned in ${report.durationMs} ms. Scoring v${report.scoringVersion}.`), "");
  return lines.join("\n");
}
