"use client";

import ArrowForward from "@mui/icons-material/ArrowForward";
import Search from "@mui/icons-material/Search";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type RegistryServer } from "@/lib/api";
import { classifyInput } from "@/lib/input";
import { ServerSearchResults } from "./ServerSearchResults";

const SEARCH_DEBOUNCE_MS = 300;

interface Props {
  examples?: { label: string; url: string }[];
}

type SearchState =
  | { kind: "idle" }
  | { kind: "loading"; query: string }
  | { kind: "results"; query: string; results: RegistryServer[] }
  | { kind: "error"; message: string };

/**
 * One box for everything: a server name searches the MCP Registry as you type;
 * a URL or domain is scanned directly.
 */
export function ScanForm({ examples = [] }: Props) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });

  const kind = classifyInput(input);
  const query = input.trim();

  useEffect(() => {
    if (kind !== "search" || query.length < 2) {
      setSearch({ kind: "idle" });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearch({ kind: "loading", query });
      try {
        const { results } = await api.search(query, controller.signal);
        setSearch({ kind: "results", query, results });
      } catch (e) {
        if (controller.signal.aborted) return;
        setSearch({ kind: "error", message: e instanceof ApiError ? e.message : "Search is unavailable right now. You can still paste a URL." });
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, query]);

  async function scan(target: string) {
    setError(null);
    setSubmitting(true);
    try {
      const result = await api.submitScan(target);
      router.push(`/scan/${result.scanId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach mcpscore. Please try again.");
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (kind === "address") void scan(query);
    else if (kind === "search" && query.length < 2) setError("Type at least 2 characters to search.");
    else if (kind === "empty") setError("Enter a server name, domain or URL.");
  }

  return (
    <Box component="form" onSubmit={onSubmit} noValidate sx={{ width: "100%", maxWidth: 680 }}>
      <Box sx={{ display: "flex", gap: 1.5, flexDirection: { xs: "column", sm: "row" } }}>
        <TextField
          fullWidth
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          placeholder="Search by name, or paste a URL or domain"
          autoComplete="off"
          spellCheck={false}
          disabled={submitting}
          error={error !== null}
          slotProps={{
            htmlInput: {
              "aria-label": "Server name, domain or URL",
              "aria-describedby": "scan-input-hint",
              sx: { fontFamily: kind === "address" ? "var(--font-mono)" : undefined, fontSize: "0.95rem" },
            },
          }}
        />
        <Button
          type="submit"
          variant="contained"
          size="large"
          loading={submitting}
          endIcon={kind === "search" ? <Search /> : <ArrowForward />}
          sx={{ flexShrink: 0, minWidth: 140 }}
        >
          {kind === "search" ? "Search" : "Scan"}
        </Button>
      </Box>

      <Typography id="scan-input-hint" variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        {kind === "address"
          ? "We'll check the URL you gave, or the usual endpoints (/mcp, /sse) if you only entered a domain."
          : "For example “weather”, mcp.example.com or https://example.com/mcp"}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}

      {search.kind === "loading" && <LinearProgress aria-label="Searching" sx={{ mt: 2 }} />}
      {search.kind === "error" && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          {search.message}
        </Alert>
      )}
      {search.kind === "results" && <ServerSearchResults query={search.query} results={search.results} disabled={submitting} onScan={(url) => void scan(url)} />}

      {examples.length > 0 && search.kind === "idle" && (
        <Box sx={{ mt: 2, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary">
            Try an example:
          </Typography>
          {examples.map((example) => (
            <Chip key={example.url} label={example.label} variant="outlined" size="small" disabled={submitting} onClick={() => void scan(example.url)} />
          ))}
        </Box>
      )}
    </Box>
  );
}
