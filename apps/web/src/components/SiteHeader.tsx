import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import { LinkButton } from "./links";
import { Logo } from "./Logo";

export function SiteHeader() {
  return (
    <Box component="header" sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "background.default" }}>
      <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 64 }}>
        <Logo />
        <Box component="nav" aria-label="Main" sx={{ display: "flex", gap: 0.5 }}>
          <LinkButton href="/leaderboard" color="inherit">
            Leaderboard
          </LinkButton>
          <LinkButton href="/rules" color="inherit">
            Rules
          </LinkButton>
          <LinkButton href="/" variant="contained">
            Scan a server
          </LinkButton>
        </Box>
      </Container>
    </Box>
  );
}
