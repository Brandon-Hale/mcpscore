import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/links";

export default function NotFound() {
  return (
    <Container maxWidth="sm" sx={{ py: 12, textAlign: "center" }}>
      <Typography variant="h2" component="h1" sx={{ mb: 2 }}>
        Page not found
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        This report or page doesn&apos;t exist.
      </Typography>
      <LinkButton href="/" variant="contained">
        Scan a server
      </LinkButton>
    </Container>
  );
}
