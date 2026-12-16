/**
 * Design tokens. Kept in a plain module (not "use client") so server components can read
 * the actual values rather than a client reference.
 */
export const tokens = {
  paper: "#F6F5F1",
  surface: "#FFFFFF",
  ink: "#1B1F23",
  inkMuted: "#5B6168",
  line: "#E4E1DA",
  petrol: "#0F4C5C",
  petrolDark: "#0A3640",
  ember: "#B5562B",
} as const;
