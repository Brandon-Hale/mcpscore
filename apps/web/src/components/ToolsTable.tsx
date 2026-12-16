import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import type { Finding, ToolSummary } from "@/lib/api";

function SafetyChip({ tool }: { tool: ToolSummary }) {
  if (tool.destructive) return <Chip size="small" label="Destructive" color="warning" variant="outlined" />;
  if (tool.readOnly) return <Chip size="small" label="Read-only" color="success" variant="outlined" />;
  return <Chip size="small" label="Not declared" variant="outlined" />;
}

export function ToolsTable({ tools, findings }: { tools: ToolSummary[]; findings: Finding[] }) {
  if (tools.length === 0) {
    return <Typography color="text.secondary">This server exposes no tools.</Typography>;
  }
  const issuesByTool = new Map<string, number>();
  for (const f of findings) if (f.target) issuesByTool.set(f.target, (issuesByTool.get(f.target) ?? 0) + 1);

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Tools">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 600 }}>Tool</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>Description</TableCell>
            <TableCell sx={{ fontWeight: 600 }}>Safety</TableCell>
            <TableCell sx={{ fontWeight: 600 }} align="right">
              Issues
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {tools.map((tool) => {
            const issues = issuesByTool.get(tool.name) ?? 0;
            return (
              <TableRow key={tool.name}>
                <TableCell sx={{ fontFamily: "var(--font-mono)", fontSize: "0.85rem", whiteSpace: "nowrap", verticalAlign: "top" }}>{tool.name}</TableCell>
                <TableCell sx={{ verticalAlign: "top" }}>
                  <Box
                    component="span"
                    sx={{ color: tool.description ? "text.secondary" : "text.disabled", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                  >
                    {tool.description || "No description"}
                  </Box>
                </TableCell>
                <TableCell sx={{ verticalAlign: "top" }}>
                  <SafetyChip tool={tool} />
                </TableCell>
                <TableCell align="right" sx={{ verticalAlign: "top", fontFamily: "var(--font-mono)", color: issues ? "warning.main" : "success.main" }}>
                  {issues || "✓"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
