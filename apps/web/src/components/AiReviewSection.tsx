import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import type { AiReview, RuleInfo } from "@/lib/api";
import { FindingsPanel } from "./FindingsPanel";

/** The optional AI review. Advisory: shown apart from the scored issues. */
export function AiReviewSection({ review, rules }: { review: AiReview; rules: Record<string, RuleInfo> }) {
  if (review.status !== "completed") {
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 3, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
        <InfoOutlined color="action" />
        <Typography color="text.secondary">{review.reason ?? "No AI review for this scan."}</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
            <AutoAwesomeOutlined fontSize="small" color="secondary" />
            <Typography variant="h6" component="h3">
              Summary
            </Typography>
            {review.model && <Chip size="small" variant="outlined" label={review.model} sx={{ ml: "auto", fontFamily: "var(--font-mono)" }} />}
          </Box>
          {review.summary && <Typography>{review.summary}</Typography>}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            AI findings are advisory and do not change the score. They can be wrong, so check each one against your definitions.
          </Typography>
        </CardContent>
      </Card>
      <FindingsPanel findings={review.findings} rules={rules} emptyMessage="The AI review found no concerns." />
    </Box>
  );
}
