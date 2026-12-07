"use client";

import { formatLatency, statusLabel, statusTone } from "./sanad-console-utils";
import { useSanadStatus } from "./useSanadStatus";

/**
 * Compact live SANAD service badge.
 *
 * Self-contained: it probes the status endpoint itself and polls every 30s,
 * so it can be dropped into any authenticated surface (assignment grading
 * panel, student evidence drawer) without extra wiring.
 */
export default function SanadServiceBadge({
  token,
  autoRefreshMs = 30_000,
}: {
  token: string | null;
  autoRefreshMs?: number;
}) {
  const { status, loading, refresh } = useSanadStatus(token, autoRefreshMs);
  const tone = statusTone(status);

  return (
    <span className={`sn-status sn-status--${tone}`} role="status">
      <span className="sn-dot" aria-hidden />
      <span>{statusLabel(status)}</span>
      {status ? (
        <span className="sn-status-ms">{formatLatency(status.latencyMs)}</span>
      ) : null}
      <button
        type="button"
        className="sn-refresh"
        onClick={refresh}
        disabled={loading || !token}
        aria-label="تحديث حالة الخدمة"
        title="تحديث حالة الخدمة"
      >
        {loading ? "…" : "↻"}
      </button>
    </span>
  );
}
