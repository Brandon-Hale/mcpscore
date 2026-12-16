import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import RuleOutlined from "@mui/icons-material/RuleOutlined";
import ShieldOutlined from "@mui/icons-material/ShieldOutlined";
import SpeedOutlined from "@mui/icons-material/SpeedOutlined";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { ScanForm } from "@/components/ScanForm";

const CHECKS: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <ShieldOutlined />, title: "Security", body: "Hidden instructions in tool descriptions, and destructive tools that clients won't ask before running." },
  { icon: <DescriptionOutlined />, title: "Quality", body: "Clear descriptions, documented parameters and safety annotations, so models use your tools correctly." },
  { icon: <RuleOutlined />, title: "Compliance", body: "Valid input schemas, spec-compliant tool names and an up-to-date protocol version." },
  { icon: <SpeedOutlined />, title: "Performance", body: "How much context your tool list consumes, how many tools you expose and handshake speed." },
];

const STEPS = [
  { title: "Paste your endpoint", body: "The URL of a remote MCP server using Streamable HTTP." },
  { title: "We read its metadata", body: "Tools, resources and prompts are listed. Nothing is ever called or changed." },
  { title: "Get a graded report", body: "A score out of 100, every issue with how to fix it, and a badge for your README." },
];

/** Comma-separated "label=url" pairs, e.g. for the local demo servers. */
function examplesFromEnv(): { label: string; url: string }[] {
  return (process.env.NEXT_PUBLIC_EXAMPLE_SERVERS ?? "")
    .split(",")
    .map((pair) => pair.split("="))
    .filter((parts): parts is [string, string] => parts.length === 2 && !!parts[0] && !!parts[1])
    .map(([label, url]) => ({ label: label.trim(), url: url.trim() }));
}

export default function HomePage() {
  return (
    <>
      <Container maxWidth="lg" sx={{ pt: { xs: 8, md: 14 }, pb: { xs: 8, md: 12 } }}>
        <Typography variant="overline" component="p" sx={{ color: "secondary.main", mb: 2 }}>
          For people building MCP servers
        </Typography>
        <Typography variant="h1" sx={{ maxWidth: 760, mb: 2.5, fontSize: { xs: "2.1rem", md: "2.75rem" } }}>
          Find out how well AI agents can actually use your MCP server.
        </Typography>
        <Typography variant="subtitle1" sx={{ maxWidth: 620, mb: 5 }}>
          mcpscore checks your server for security risks, unclear tools and spec problems, then tells you exactly what to fix.
        </Typography>
        <ScanForm examples={examplesFromEnv()} />
      </Container>

      <Box sx={{ bgcolor: "background.paper", borderTop: 1, borderBottom: 1, borderColor: "divider", py: { xs: 8, md: 10 } }}>
        <Container maxWidth="lg">
          <Typography variant="h2" sx={{ mb: 1 }}>
            What gets checked
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 5, maxWidth: 560 }}>
            Thirteen checks across four categories. Any security error fails a server, however good the rest is.
          </Typography>
          <Grid container spacing={2.5}>
            {CHECKS.map((check) => (
              <Grid key={check.title} size={{ xs: 12, sm: 6, md: 3 }}>
                <Card sx={{ height: "100%", bgcolor: "background.default" }}>
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ color: "primary.main", mb: 1.5, display: "flex" }}>{check.icon}</Box>
                    <Typography variant="h5" sx={{ mb: 1 }}>
                      {check.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {check.body}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 8, md: 10 } }}>
        <Typography variant="h2" sx={{ mb: 5 }}>
          How it works
        </Typography>
        <Grid container spacing={4}>
          {STEPS.map((step, index) => (
            <Grid key={step.title} size={{ xs: 12, md: 4 }}>
              <Typography sx={{ fontFamily: "var(--font-mono)", color: "secondary.main", fontWeight: 500, mb: 1 }}>0{index + 1}</Typography>
              <Typography variant="h5" sx={{ mb: 1 }}>
                {step.title}
              </Typography>
              <Typography color="text.secondary">{step.body}</Typography>
            </Grid>
          ))}
        </Grid>
      </Container>
    </>
  );
}
