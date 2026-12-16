import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { CopyButton } from "./CopyButton";

export function BadgeSnippet({ badgeUrl, reportUrl }: { badgeUrl: string; reportUrl: string }) {
  const markdown = `[![mcpscore](${badgeUrl})](${reportUrl})`;
  return (
    <Box>
      {/* eslint-disable-next-line @next/next/no-img-element -- dynamic SVG badge */}
      <img src={badgeUrl} alt="mcpscore badge" height={20} />
      <Box sx={{ mt: 2, display: "flex", gap: 1, alignItems: "stretch", flexDirection: { xs: "column", sm: "row" } }}>
        <Typography
          component="code"
          sx={{ flex: 1, p: 1.5, borderRadius: 1.5, bgcolor: "background.default", border: 1, borderColor: "divider", fontFamily: "var(--font-mono)", fontSize: "0.8rem", wordBreak: "break-all" }}
        >
          {markdown}
        </Typography>
        <CopyButton text={markdown} label="Copy markdown" variant="outlined" />
      </Box>
    </Box>
  );
}
