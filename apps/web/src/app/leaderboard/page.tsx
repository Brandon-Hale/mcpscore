import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { LinkButton, TextLink } from "@/components/links";
import { api, type LeaderboardEntry } from "@/lib/api";
import { GRADE_COLOURS } from "@/lib/grade";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "MCP servers scanned on mcpscore, ranked by their latest score.",
};

// Rendered per request (API data is cached for a minute), so builds never depend on the API being up.
export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ cursor?: string | string[] }>;
}

export default async function LeaderboardPage({ searchParams }: Props) {
  const { cursor } = await searchParams;
  const { servers, nextCursor } = await api.getLeaderboard(typeof cursor === "string" ? cursor : undefined);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 5, md: 8 } }}>
      <Typography variant="h1" sx={{ mb: 2, fontSize: { xs: "2rem", md: "2.5rem" } }}>
        Leaderboard
      </Typography>
      <Typography variant="subtitle1" sx={{ mb: 5, maxWidth: 680 }}>
        Every MCP server scanned on mcpscore, ranked by its latest score. Rescan a server to update its place.
      </Typography>

      {servers.length === 0 ? (
        <Box sx={{ p: 4, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
          <Typography sx={{ mb: 2 }}>{cursor ? "No more servers." : "No servers have been scanned yet."}</Typography>
          <LinkButton href="/" variant="contained">
            Scan a server
          </LinkButton>
        </Box>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table aria-label="Servers ranked by score">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, width: 64 }}>Rank</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Server</TableCell>
                <TableCell sx={{ fontWeight: 600 }} align="right">
                  Score
                </TableCell>
                <TableCell sx={{ fontWeight: 600, display: { xs: "none", sm: "table-cell" } }} align="right">
                  Tools
                </TableCell>
                <TableCell sx={{ fontWeight: 600, display: { xs: "none", md: "table-cell" } }}>Last scanned</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {servers.map((server) => (
                <Row key={server.serverId} server={server} />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Box sx={{ display: "flex", gap: 1, mt: 3 }}>
        {cursor && (
          <LinkButton href="/leaderboard" variant="outlined">
            Back to top
          </LinkButton>
        )}
        {nextCursor && (
          <LinkButton href={`/leaderboard?cursor=${encodeURIComponent(nextCursor)}`} variant="outlined">
            Next 50
          </LinkButton>
        )}
      </Box>
    </Container>
  );
}

function Row({ server }: { server: LeaderboardEntry }) {
  return (
    <TableRow hover>
      <TableCell sx={{ fontFamily: "var(--font-mono)", color: "text.secondary" }}>{server.rank}</TableCell>
      <TableCell sx={{ minWidth: 0 }}>
        <TextLink href={`/report/${server.latestScanId}`} sx={{ fontWeight: 600 }}>
          {server.name ?? "Unnamed server"}
        </TextLink>
        <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem", color: "text.secondary", wordBreak: "break-all" }}>{server.url}</Typography>
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
        <Box component="span" sx={{ fontFamily: "var(--font-mono)", mr: 1 }}>
          {server.latestScore}
        </Box>
        <Box
          component="span"
          aria-label={`Grade ${server.latestGrade}`}
          sx={{ display: "inline-block", minWidth: 28, px: 0.75, borderRadius: 1, color: "#fff", fontWeight: 700, textAlign: "center", bgcolor: GRADE_COLOURS[server.latestGrade] }}
        >
          {server.latestGrade}
        </Box>
      </TableCell>
      <TableCell align="right" sx={{ fontFamily: "var(--font-mono)", display: { xs: "none", sm: "table-cell" } }}>
        {server.toolCount ?? "–"}
      </TableCell>
      <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap", display: { xs: "none", md: "table-cell" } }}>
        <time dateTime={server.updatedAt}>{new Date(server.updatedAt).toLocaleDateString("en-AU", { dateStyle: "medium", timeZone: "UTC" })}</time>
      </TableCell>
    </TableRow>
  );
}
