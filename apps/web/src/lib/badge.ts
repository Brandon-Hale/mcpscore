import { GRADE_COLOURS, type Grade } from "./grade";

const LABEL = "mcpscore";
const LABEL_COLOUR = "#3A4148";
const UNKNOWN_COLOUR = "#8A9096";
/** Approximate glyph width of 11px Verdana, which badge renderers conventionally use. */
const CHAR_WIDTH = 6.6;
const PADDING = 10;

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Flat, shields-style SVG badge. */
export function renderBadge(result: { score: number; grade: Grade } | null): string {
  const value = result ? `${result.score} · ${result.grade}` : "not scanned";
  const colour = result ? GRADE_COLOURS[result.grade] : UNKNOWN_COLOUR;
  const labelWidth = Math.round(LABEL.length * CHAR_WIDTH + PADDING * 2);
  const valueWidth = Math.round(value.length * CHAR_WIDTH + PADDING * 2);
  const width = labelWidth + valueWidth;
  const label = escapeXml(LABEL);
  const text = escapeXml(value);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${label}: ${text}">
<title>${label}: ${text}</title>
<clipPath id="r"><rect width="${width}" height="20" rx="3"/></clipPath>
<g clip-path="url(#r)">
<rect width="${labelWidth}" height="20" fill="${LABEL_COLOUR}"/>
<rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${colour}"/>
</g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11">
<text x="${labelWidth / 2}" y="14">${label}</text>
<text x="${labelWidth + valueWidth / 2}" y="14">${text}</text>
</g>
</svg>`;
}
