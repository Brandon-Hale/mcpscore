import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { GRADE_COLOURS, type Grade } from "@/lib/grade";
import { tokens } from "@/tokens";

const SIZE = 168;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreDial({ score, grade }: { score: number; grade: Grade }) {
  const colour = GRADE_COLOURS[grade];
  const filled = (Math.max(0, Math.min(100, score)) / 100) * CIRCUMFERENCE;
  return (
    <Box role="img" aria-label={`Score ${score} out of 100, grade ${grade}`} sx={{ position: "relative", width: SIZE, height: SIZE, flexShrink: 0 }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={tokens.line} strokeWidth={STROKE} />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={colour}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
      </svg>
      <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <Typography sx={{ fontSize: "2.75rem", fontWeight: 700, lineHeight: 1, letterSpacing: "-0.03em" }}>{score}</Typography>
        <Typography sx={{ fontWeight: 700, color: colour, mt: 0.5 }}>Grade {grade}</Typography>
      </Box>
    </Box>
  );
}
