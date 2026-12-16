import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { ScanProgress } from "@/components/ScanProgress";

export const metadata: Metadata = { title: "Scanning", robots: { index: false } };

export default async function ScanPage({ params }: { params: Promise<{ scanId: string }> }) {
  const { scanId } = await params;
  return (
    <Container maxWidth="md" sx={{ py: { xs: 6, md: 10 } }}>
      <ScanProgress scanId={scanId} />
    </Container>
  );
}
