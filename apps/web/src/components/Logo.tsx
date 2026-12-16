import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { tokens } from "@/tokens";

/** Wordmark with a small gauge mark. */
export function Logo() {
  return (
    <NextLink href="/" aria-label="mcpscore home" style={{ display: "flex", alignItems: "center", gap: 8, color: "inherit", textDecoration: "none" }}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <rect width="26" height="26" rx="7" fill={tokens.petrol} />
        <path d="M6.5 16.5a6.5 6.5 0 0 1 13 0" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M6.5 16.5a6.5 6.5 0 0 1 10.6-5.05" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="13" cy="16.5" r="1.6" fill={tokens.ember} />
      </svg>
      <Typography component="span" sx={{ fontWeight: 700, fontSize: "1.125rem", letterSpacing: "-0.02em" }}>
        mcpscore
      </Typography>
    </NextLink>
  );
}
