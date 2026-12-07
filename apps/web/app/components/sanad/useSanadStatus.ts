"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type SanadServiceStatus } from "@/app/lib/api";

/**
 * Shared SANAD service-status probe.
 *
 * One hook for the console, the assignment badge, and the evidence drawer so
 * every surface tells the same story. An unreachable service is rendered as
 * `down` (never a crashed page), and polling is opt-in.
 */
export function useSanadStatus(token: string | null, autoRefreshMs = 0) {
  const [status, setStatus] = useState<SanadServiceStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setStatus(await api.getSanadStatus(token));
    } catch {
      setStatus({
        service: "SANAD",
        status: "down",
        qdrantOk: false,
        dbOk: false,
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    if (!autoRefreshMs) return;
    const id = window.setInterval(() => void refresh(), autoRefreshMs);
    return () => window.clearInterval(id);
  }, [refresh, autoRefreshMs]);

  return { status, loading, refresh };
}
