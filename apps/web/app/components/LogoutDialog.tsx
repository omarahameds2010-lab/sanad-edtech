"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/lib/auth";
import { useLang } from "@/app/components/landing/i18n";
import { studentDict } from "@/app/student/i18n";
import ConfirmDialog from "@/app/student/components/ConfirmDialog";

export interface LogoutDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * One confirmation surface for every logout path (settings + student orb).
 * The copy is intentionally warm: this is a classroom platform, not a bank.
 */
export default function LogoutDialog({
  open,
  onClose,
}: LogoutDialogProps) {
  const { logout } = useAuth();
  const { lang } = useLang();
  const copy = studentDict[lang].logout;
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) setBusy(false);
  }, [open]);

  function confirmLogout() {
    setBusy(true);
    logout();
    router.replace("/login");
  }

  return (
    <ConfirmDialog
      open={open}
      eyebrow={copy.eyebrow}
      title={copy.title}
      body={copy.body}
      confirmLabel={copy.confirm}
      cancelLabel={copy.cancel}
      busy={busy}
      onConfirm={confirmLogout}
      onCancel={() => {
        if (!busy) onClose();
      }}
    />
  );
}
