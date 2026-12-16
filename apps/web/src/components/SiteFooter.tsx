import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { TextLink } from "./links";

export function SiteFooter() {
  return (
    <Box component="footer" sx={{ borderTop: 1, borderColor: "divider", mt: 10, py: 4 }}>
      <Container maxWidth="lg" sx={{ display: "flex", flexWrap: "wrap", gap: 3, justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">
          © {new Date().getFullYear()} mcpscore. Scans read server metadata only and never call tools.
        </Typography>
        <Box sx={{ display: "flex", gap: 3 }}>
          <TextLink href="/rules" variant="body2" color="text.secondary">
            Rules
          </TextLink>
          <Link href="https://github.com/Brandon-Hale/mcpscore" variant="body2" color="text.secondary">
            Source
          </Link>
        </Box>
      </Container>
    </Box>
  );
}
