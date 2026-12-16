"use client";

import CloudOffOutlined from "@mui/icons-material/CloudOffOutlined";
import ErrorOutlined from "@mui/icons-material/ErrorOutlined";
import LinkOff from "@mui/icons-material/LinkOff";
import LockOutlined from "@mui/icons-material/LockOutlined";
import TimerOutlined from "@mui/icons-material/TimerOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api, type Scan } from "@/lib/api";

const POLL_INTERVAL_MS = 1500;
const GIVE_UP_AFTER_MS = 120_000;

const STEPS = ["Queued", "Reading server metadata", "Report ready"];

const FAILURE_ICONS: Record<string, ReactNode> = {
  auth_required: <LockOutlined fontSize="large" />,
  unreachable: <CloudOffOutlined fontSize="large" />,
  timeout: <TimerOutlined fontSize="large" />,
  not_mcp: <LinkOff fontSize="large" />,
  blocked_address: <LinkOff fontSize="large" />,
};

type State =
  | { kind: "loading" }
  | { kind: "scan"; scan: Scan }
  | { kind: "missing" }
  | { kind: "stalled" };

export function ScanProgress({ scanId }: { scanId: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    async function poll() {
      try {
        const scan = await api.getScan(scanId);
        if (cancelled) return;
        if (!scan) return setState({ kind: "missing" });
        setState({ kind: "scan", scan });
        if (scan.status === "done") return router.replace(`/report/${scanId}`);
        if (scan.status === "failed") return;
      } catch {
        // Transient network error: keep polling until the time limit.
      }
      if (Date.now() - startedAt > GIVE_UP_AFTER_MS) return setState({ kind: "stalled" });
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    }

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scanId, router]);

  if (state.kind === "missing") {
    return <Message title="Scan not found" body="This scan does not exist or has expired." />;
  }
  if (state.kind === "stalled") {
    return <Message title="This is taking longer than expected" body="The scan has not finished. Refresh this page to check again, or start a new scan." />;
  }
  if (state.kind === "scan" && state.scan.status === "failed") {
    return (
      <Message
        icon={FAILURE_ICONS[state.scan.errorCode ?? ""] ?? <ErrorOutlined fontSize="large" />}
        title="We couldn't scan this server"
        body={state.scan.error ?? "The scan failed."}
        url={state.scan.url}
      />
    );
  }

  const activeStep = state.kind === "scan" && state.scan.status === "running" ? 1 : state.kind === "scan" && state.scan.status === "done" ? 2 : 0;
  const url = state.kind === "scan" ? state.scan.url : null;

  return (
    <Card>
      <LinearProgress aria-label="Scan in progress" />
      <CardContent sx={{ p: { xs: 3, md: 5 } }}>
        <Typography variant="h3" sx={{ mb: 1 }}>
          Scanning…
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 4, fontFamily: "var(--font-mono)", fontSize: "0.9rem", wordBreak: "break-all" }}>
          {url ?? " "}
        </Typography>
        <Stepper activeStep={activeStep} alternativeLabel>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 4, textAlign: "center" }}>
          Most scans finish in a few seconds. We only read metadata; no tools are called.
        </Typography>
      </CardContent>
    </Card>
  );
}

function Message({ icon, title, body, url }: { icon?: ReactNode; title: string; body: string; url?: string }) {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 3, md: 5 }, textAlign: "center" }}>
        {icon && <Box sx={{ color: "text.secondary", mb: 2 }}>{icon}</Box>}
        <Typography variant="h3" sx={{ mb: 1.5 }}>
          {title}
        </Typography>
        {url && (
          <Typography color="text.secondary" sx={{ mb: 2, fontFamily: "var(--font-mono)", fontSize: "0.9rem", wordBreak: "break-all" }}>
            {url}
          </Typography>
        )}
        <Typography color="text.secondary" sx={{ mb: 4, maxWidth: 520, mx: "auto" }}>
          {body}
        </Typography>
        <Button component={NextLink} href="/" variant="contained">
          Scan another server
        </Button>
      </CardContent>
    </Card>
  );
}
