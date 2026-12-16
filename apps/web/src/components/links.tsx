"use client";

import Button, { type ButtonProps } from "@mui/material/Button";
import Link, { type LinkProps } from "@mui/material/Link";
import NextLink from "next/link";

/**
 * MUI components that render a Next.js link. They live in a client module because server
 * components cannot pass the NextLink component itself as a prop.
 */
export function LinkButton({ href, ...props }: ButtonProps & { href: string }) {
  return <Button component={NextLink} href={href} {...props} />;
}

export function TextLink({ href, ...props }: LinkProps & { href: string }) {
  return <Link component={NextLink} href={href} {...props} />;
}
