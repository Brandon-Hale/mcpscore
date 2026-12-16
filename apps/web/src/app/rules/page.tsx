import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { SeverityIcon } from "@/components/SeverityIcon";
import { api } from "@/lib/api";
import { CATEGORY_LABELS, CATEGORY_ORDER, SEVERITY_LABELS } from "@/lib/grade";

export const metadata: Metadata = {
  title: "Rules",
  description: "Every check mcpscore runs against an MCP server, why it matters and how to fix it.",
};

// Rendered per request (API data is still cached for an hour), so builds never depend on the API being up.
export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const { rules, scoringVersion } = await api.getRules();

  return (
    <Container maxWidth="md" sx={{ py: { xs: 5, md: 8 } }}>
      <Typography variant="h1" sx={{ mb: 2, fontSize: { xs: "2rem", md: "2.5rem" } }}>
        Rules
      </Typography>
      <Typography variant="subtitle1" sx={{ mb: 3 }}>
        Each category starts at 100. Errors cost 15 points, warnings 5 and info 1, up to 30 per rule. The overall score weights security 35%, quality 30%, compliance 20% and performance 15%.
      </Typography>
      <Typography sx={{ mb: 6, p: 2, borderRadius: 2, bgcolor: "background.paper", border: 1, borderColor: "divider" }}>
        <strong>Any security error caps the score at 49 (grade F)</strong>, however good the rest of the server is.
      </Typography>

      {CATEGORY_ORDER.map((category) => {
        const inCategory = rules.filter((r) => r.category === category);
        if (inCategory.length === 0) return null;
        return (
          <Box component="section" key={category} sx={{ mb: 6 }}>
            <Typography variant="h3" component="h2" sx={{ mb: 2 }}>
              {CATEGORY_LABELS[category]}
            </Typography>
            <Box sx={{ display: "grid", gap: 2 }}>
              {inCategory.map((rule) => (
                <Card key={rule.id} id={rule.id} sx={{ scrollMarginTop: 24, "&:target": { borderColor: "primary.main", boxShadow: "0 0 0 1px var(--mui-palette-primary-main)" } }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5, flexWrap: "wrap" }}>
                      <SeverityIcon severity={rule.severity} />
                      <Typography variant="h5" component="h3">
                        {rule.title}
                      </Typography>
                      <Chip size="small" variant="outlined" label={SEVERITY_LABELS[rule.severity]} sx={{ ml: "auto" }} />
                    </Box>
                    <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem", color: "text.secondary", mb: 1.5 }}>{rule.id}</Typography>
                    <Typography sx={{ mb: 1.5 }}>{rule.description}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      <strong>Why it matters:</strong> {rule.rationale}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      <strong>How to fix:</strong> {rule.remediation}
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </Box>
          </Box>
        );
      })}

      <Typography variant="body2" color="text.secondary">
        Scoring version {scoringVersion}.
      </Typography>
    </Container>
  );
}
