"use client";

import Link from "next/link";
import SanadLogo from "@/app/components/brand/SanadLogo";
import { useLang } from "./i18n";

/**
 * Landing / public brand link.
 *
 * The visual identity is the SANAD corporate lockup (architectural symbol +
 * tracked SANAD wordmark + descriptor). `color` lets dark footers and shells
 * flip to the Warm Ivory edition without swapping assets.
 */
export default function Logo({
  color = "ink",
  size = 30,
}: {
  color?: "ink" | "ivory";
  size?: number;
}) {
  const { lang } = useLang();
  const isAr = lang === "ar";

  return (
    <Link
      href="/"
      aria-label={isAr ? "سند — الصفحة الرئيسية" : "SANAD — home"}
      className="lp-brand-link"
    >
      <SanadLogo color={color} size={size} />
    </Link>
  );
}
