"use client";

import ArrowForward from "@mui/icons-material/ArrowForward";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";

interface Props {
  examples?: { label: string; url: string }[];
}

export function ScanForm({ examples = [] }: Props) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(target: string) {
    const trimmed = target.trim();
    if (!URL.canParse(trimmed)) {
      setError("Enter the full URL of the MCP endpoint, starting with https://");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await api.submitScan(trimmed);
      router.push(`/scan/${result.scanId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach mcpscore. Please try again.");
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(url);
  }

  return (
    <Box component="form" onSubmit={onSubmit} noValidate sx={{ width: "100%", maxWidth: 680 }}>
      <Box sx={{ display: "flex", gap: 1.5, flexDirection: { xs: "column", sm: "row" } }}>
        <TextField
          fullWidth
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-server.example.com/mcp"
          autoComplete="off"
          spellCheck={false}
          disabled={submitting}
          error={error !== null}
          slotProps={{ htmlInput: { "aria-label": "MCP server URL", inputMode: "url", sx: { fontFamily: "var(--font-mono)", fontSize: "0.95rem" } } }}
        />
        <Button type="submit" variant="contained" size="large" loading={submitting} endIcon={<ArrowForward />} sx={{ flexShrink: 0, minWidth: 140 }}>
          Scan
        </Button>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
      {examples.length > 0 && (
        <Box sx={{ mt: 2, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary">
            Try an example:
          </Typography>
          {examples.map((example) => (
            <Chip key={example.url} label={example.label} variant="outlined" size="small" disabled={submitting} onClick={() => void submit(example.url)} />
          ))}
        </Box>
      )}
    </Box>
  );
}
