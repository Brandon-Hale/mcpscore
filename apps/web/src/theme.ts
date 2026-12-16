"use client";

import { createTheme } from "@mui/material/styles";

import { tokens } from "./tokens";

export { tokens };

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: "light",
    primary: { main: tokens.petrol, dark: tokens.petrolDark, contrastText: "#FFFFFF" },
    secondary: { main: tokens.ember, contrastText: "#FFFFFF" },
    success: { main: "#2E7D4F" },
    warning: { main: "#B7791F" },
    error: { main: "#B3261E" },
    info: { main: "#3C6E91" },
    background: { default: tokens.paper, paper: tokens.surface },
    text: { primary: tokens.ink, secondary: tokens.inkMuted },
    divider: tokens.line,
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "var(--font-sans), system-ui, sans-serif",
    h1: { fontSize: "2.75rem", fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15 },
    h2: { fontSize: "2rem", fontWeight: 600, letterSpacing: "-0.015em" },
    h3: { fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.01em" },
    h4: { fontSize: "1.25rem", fontWeight: 600 },
    h5: { fontSize: "1.0625rem", fontWeight: 600 },
    h6: { fontSize: "0.9375rem", fontWeight: 600 },
    subtitle1: { color: tokens.inkMuted, fontSize: "1.125rem", lineHeight: 1.6 },
    body1: { lineHeight: 1.65 },
    button: { textTransform: "none", fontWeight: 600 },
    overline: { fontWeight: 600, letterSpacing: "0.08em", color: tokens.inkMuted },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8, paddingInline: 18 } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { outlined: { borderColor: tokens.line } },
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 600 } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { backgroundColor: tokens.surface },
        notchedOutline: { borderColor: tokens.line },
      },
    },
    MuiLink: {
      defaultProps: { underline: "hover" },
    },
    MuiTableCell: {
      styleOverrides: { root: { borderColor: tokens.line } },
    },
  },
});

