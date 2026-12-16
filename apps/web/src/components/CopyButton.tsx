"use client";

import Check from "@mui/icons-material/Check";
import ContentCopy from "@mui/icons-material/ContentCopy";
import Button, { type ButtonProps } from "@mui/material/Button";
import { useState } from "react";

export function CopyButton({ text, label = "Copy", ...props }: { text: string; label?: string } & ButtonProps) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (e.g. insecure context); the text stays visible to copy by hand.
    }
  }
  return (
    <Button onClick={copy} startIcon={copied ? <Check /> : <ContentCopy />} {...props}>
      {copied ? "Copied" : label}
    </Button>
  );
}
