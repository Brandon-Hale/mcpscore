import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AiReviewSection } from "@/components/AiReviewSection";
import { BadgeSnippet } from "@/components/BadgeSnippet";
import { CategoryBars } from "@/components/CategoryBars";
import { CopyButton } from "@/components/CopyButton";
import { FindingsPanel } from "@/components/FindingsPanel";
import { RescanButton } from "@/components/RescanButton";
import { ScoreDial } from "@/components/ScoreDial";
import { ToolsTable } from "@/components/ToolsTable";
import { api, siteUrl, type RuleInfo } from "@/lib/api";

interface Props {
  params: Promise<{ scanId: string }>;
}

async function loadReport(scanId: string) {
  const scan = await api.getScan(scanId);
  if (!scan) notFound();
  if (scan.status !== "done" || !scan.report) redirect(`/scan/${scanId}`);
  return { scan, report: scan.report };
}

/** Rule docs are a nice-to-have on this page; a failure here should not break the report. */
async function loadRules(): Promise<Record<string, RuleInfo>> {
  try {
    const { rules } = await api.getRules();
    return Object.fromEntries(rules.map((r) => [r.id, r]));
  } catch {
    return {};
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { scanId } = await params;
  const scan = await api.getScan(scanId).catch(() => null);
  if (!scan?.report) return { title: "Report" };
  const name = scan.report.server.name ?? scan.url;
  const title = `${name}: ${scan.report.score.overall}/100 (${scan.report.score.grade})`;
  return { title, description: `MCP server report for ${name}.`, openGraph: { title } };
}

export default async function ReportPage({ params }: Props) {
  const { scanId } = await params;
  const [{ scan, report }, rules] = await Promise.all([loadReport(scanId), loadRules()]);
  const reportUrl = `${siteUrl()}/report/${scanId}`;
  const badgeUrl = `${siteUrl()}/badge/${scan.serverId}`;
  const scannedAt = new Date(report.scannedAt);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
      <Box component="header" sx={{ display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between", alignItems: "flex-start", mb: 4 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.5, flexWrap: "wrap" }}>
            <Typography variant="h2" component="h1" sx={{ wordBreak: "break-word" }}>
              {report.server.name ?? "Unnamed server"}
            </Typography>
            {report.server.version && <Chip size="small" label={`v${report.server.version}`} variant="outlined" />}
          </Box>
          <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.9rem", color: "text.secondary", mt: 1, wordBreak: "break-all" }}>{report.target}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Scanned <time dateTime={report.scannedAt}>{scannedAt.toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>
            {" · "}Protocol {report.server.protocolVersion ?? "unknown"}
            {report.transport === "sse" && " (legacy SSE transport)"}
            {" · "}
            {plural(report.server.toolCount, "tool")}, {plural(report.server.resourceCount, "resource")}, {plural(report.server.promptCount, "prompt")}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1 }}>
          <RescanButton url={scan.url} />
          <CopyButton text={reportUrl} label="Copy link" variant="outlined" />
        </Box>
      </Box>

      <Card sx={{ mb: 5 }}>
        <CardContent sx={{ p: { xs: 3, md: 4 }, display: "flex", gap: { xs: 4, md: 8 }, alignItems: "center", flexDirection: { xs: "column", sm: "row" } }}>
          <ScoreDial score={report.score.overall} grade={report.score.grade} />
          <CategoryBars categories={report.score.categories} />
        </CardContent>
      </Card>

      <Section title="Issues" subtitle="Ordered by severity. Expand an issue to see why it matters and how to fix it.">
        <FindingsPanel findings={report.findings} rules={rules} />
      </Section>

      {report.aiReview && (
        <Section title="AI review" subtitle="Claude reads the definitions for problems that pattern checks miss: paraphrased hidden instructions, misleading descriptions, unclear and overlapping tools.">
          <AiReviewSection review={report.aiReview} rules={rules} />
        </Section>
      )}

      <Section title="Tools" subtitle="Everything this server exposes to AI agents.">
        <ToolsTable tools={report.tools} findings={report.findings} />
      </Section>

      <Section title="Add a badge to your README" subtitle="Shows this server's latest score and links to its report.">
        <Card>
          <CardContent sx={{ p: 3 }}>
            <BadgeSnippet badgeUrl={badgeUrl} reportUrl={reportUrl} />
          </CardContent>
        </Card>
      </Section>

      <Typography variant="body2" color="text.secondary">
        Scoring version {report.scoringVersion}. Scan took {report.durationMs} ms.
      </Typography>
    </Container>
  );
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ mb: 6 }}>
      <Typography variant="h3" component="h2" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2.5 }}>
        {subtitle}
      </Typography>
      {children}
    </Box>
  );
}
