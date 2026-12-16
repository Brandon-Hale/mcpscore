import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { CATEGORY_LABELS, CATEGORY_ORDER, GRADE_COLOURS, gradeFor, type Category } from "@/lib/grade";
import { tokens } from "@/tokens";

export function CategoryBars({ categories }: { categories: Partial<Record<Category, number>> }) {
  return (
    <Box component="dl" sx={{ m: 0, display: "grid", gap: 2, width: "100%" }}>
      {CATEGORY_ORDER.map((category) => {
        const value = categories[category] ?? 0;
        return (
          <Box key={category}>
            <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.75 }}>
              <Typography component="dt" variant="body2" sx={{ fontWeight: 600 }}>
                {CATEGORY_LABELS[category]}
              </Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, fontFamily: "var(--font-mono)" }}>
                {value}
              </Typography>
            </Box>
            <Box sx={{ height: 8, borderRadius: 4, bgcolor: tokens.line, overflow: "hidden" }} aria-hidden="true">
              <Box sx={{ height: "100%", width: `${value}%`, bgcolor: GRADE_COLOURS[gradeFor(value)], borderRadius: 4 }} />
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
