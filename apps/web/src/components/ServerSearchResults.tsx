"use client";

import LockOutlined from "@mui/icons-material/LockOutlined";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import type { RegistryServer } from "@/lib/api";

const MAX_SHOWN = 10;

/** The remote we would scan: the first one that is scannable and needs no key. */
export function pickRemote(server: RegistryServer) {
  const scannable = server.remotes.filter((r) => r.scannable);
  return scannable.find((r) => !r.requiresAuth) ?? scannable[0] ?? null;
}

interface Props {
  query: string;
  results: RegistryServer[];
  disabled: boolean;
  onScan: (url: string) => void;
}

export function ServerSearchResults({ query, results, disabled, onScan }: Props) {
  if (results.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ mt: 2 }}>
        No remote MCP servers found for &ldquo;{query}&rdquo;. Try another name, or paste the server&apos;s URL.
      </Typography>
    );
  }

  return (
    <Paper variant="outlined" sx={{ mt: 2, overflow: "hidden" }}>
      <Box component="ul" aria-label="Matching servers" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {results.slice(0, MAX_SHOWN).map((server) => {
          const remote = pickRemote(server);
          const label = server.title ?? server.name;
          return (
            <Box
              component="li"
              key={server.name}
              sx={{ display: "flex", gap: 2, alignItems: "flex-start", p: 2, "&:not(:last-of-type)": { borderBottom: 1, borderColor: "divider" } }}
            >
              <Avatar
                src={server.iconUrl ?? undefined}
                alt=""
                variant="rounded"
                slotProps={{ img: { referrerPolicy: "no-referrer", loading: "lazy" } }}
                sx={{ width: 36, height: 36, bgcolor: "background.default", color: "text.secondary", border: 1, borderColor: "divider", fontSize: "0.9rem" }}
              >
                {label.charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
                <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", color: "text.secondary", wordBreak: "break-all" }}>
                  {remote?.url ?? server.name}
                </Typography>
                {server.description && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 0.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                  >
                    {server.description}
                  </Typography>
                )}
              </Box>
              <Box sx={{ flexShrink: 0, alignSelf: "center" }}>
                {!remote ? (
                  <Chip size="small" variant="outlined" label="Not scannable" />
                ) : remote.requiresAuth ? (
                  <Chip size="small" variant="outlined" icon={<LockOutlined />} label="Needs API key" />
                ) : (
                  <Button variant="outlined" size="small" disabled={disabled} onClick={() => onScan(remote.url)}>
                    Scan
                  </Button>
                )}
              </Box>
            </Box>
          );
        })}
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 2, py: 1, borderTop: 1, borderColor: "divider", bgcolor: "background.default" }}>
        {results.length > MAX_SHOWN ? `Showing ${MAX_SHOWN} of ${results.length} matches. ` : ""}Results from the official MCP Registry.
      </Typography>
    </Paper>
  );
}
