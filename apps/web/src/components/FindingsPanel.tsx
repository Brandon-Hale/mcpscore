"use client";

import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useMemo, useState } from "react";
import type { Finding, RuleInfo } from "@/lib/api";
import { SEVERITY_ORDER, type Severity } from "@/lib/grade";
import { SeverityIcon } from "./SeverityIcon";

type Filter = "all" | Severity;

const FILTER_LABELS: Record<Severity, string> = { error: "Errors", warn: "Warnings", info: "Info" };

export function FindingsPanel({
  findings,
  rules,
  emptyMessage = "No issues found. This server passes every check.",
}: {
  findings: Finding[];
  rules: Record<string, RuleInfo>;
  emptyMessage?: string;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const sorted = useMemo(() => [...findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]), [findings]);
  const counts = useMemo(() => {
    const result: Record<Severity, number> = { error: 0, warn: 0, info: 0 };
    for (const f of findings) result[f.severity] += 1;
    return result;
  }, [findings]);
  const visible = filter === "all" ? sorted : sorted.filter((f) => f.severity === filter);

  if (findings.length === 0) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 3, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
        <CheckCircleOutlined color="success" />
        <Typography>{emptyMessage}</Typography>
      </Box>
    );
  }

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: `All ${findings.length}` },
    ...(["error", "warn", "info"] as const)
      .filter((s) => counts[s] > 0)
      .map((s) => ({ value: s, label: `${FILTER_LABELS[s]} ${counts[s]}` })),
  ];

  return (
    <Box>
      <Box role="group" aria-label="Filter issues by severity" sx={{ display: "flex", gap: 1, mb: 2, flexWrap: "wrap" }}>
        {filters.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            onClick={() => setFilter(f.value)}
            color={filter === f.value ? "primary" : "default"}
            variant={filter === f.value ? "filled" : "outlined"}
            aria-pressed={filter === f.value}
          />
        ))}
      </Box>
      <Box>
        {visible.map((finding, index) => {
          const rule = rules[finding.ruleId];
          return (
            <Accordion key={`${finding.ruleId}-${finding.target ?? ""}-${index}`} disableGutters variant="outlined" sx={{ "&:not(:last-of-type)": { borderBottom: 0 } }}>
              <AccordionSummary expandIcon={<ExpandMore />} sx={{ "& .MuiAccordionSummary-content": { alignItems: "center", gap: 1.5, minWidth: 0 } }}>
                <SeverityIcon severity={finding.severity} />
                <Typography sx={{ flex: 1, minWidth: 0 }}>{finding.message}</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ pl: 6.5, pb: 2.5 }}>
                {rule ? (
                  <Box sx={{ display: "grid", gap: 1.5 }}>
                    <Box>
                      <Typography variant="h6">Why it matters</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {rule.rationale}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="h6">How to fix</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {rule.remediation}
                      </Typography>
                    </Box>
                  </Box>
                ) : null}
                <Link component={NextLink} href={`/rules#${encodeURIComponent(finding.ruleId)}`} variant="body2" sx={{ display: "inline-block", mt: 1.5, fontFamily: "var(--font-mono)" }}>
                  {finding.ruleId}
                </Link>
              </AccordionDetails>
            </Accordion>
          );
        })}
      </Box>
    </Box>
  );
}
