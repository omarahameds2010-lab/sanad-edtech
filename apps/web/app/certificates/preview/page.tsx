import type { Metadata } from "next";
import { CertificatePreview } from "@/app/components/certificates/CertificatePreview";

export const metadata: Metadata = {
  title: "Certificate preview — SANAD",
  description: "Interactive preview-only certificate design. Not issued and cannot be verified.",
};

export default function CertificatePreviewPage() {
  return <CertificatePreview />;
}
