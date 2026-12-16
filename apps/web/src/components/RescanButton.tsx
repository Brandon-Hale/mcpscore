"use client";

import Refresh from "@mui/icons-material/Refresh";
import Button from "@mui/material/Button";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

/** Starts a new scan of the same URL. Recent scans are reused by the API, so this is cheap. */
export function RescanButton({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function rescan() {
    setBusy(true);
    setFailed(false);
    try {
      const { scanId } = await api.submitScan(url);
      router.push(`/scan/${scanId}`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return (
    <Button onClick={rescan} loading={busy} startIcon={<Refresh />} variant="outlined" color={failed ? "error" : "primary"}>
      {failed ? "Try again" : "Rescan"}
    </Button>
  );
}
