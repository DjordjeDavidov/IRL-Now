"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Counts = { messagesUnreadCount: number; activityUnreadCount: number; pendingBusinessInviteCount?: number; pendingSmartInviteCount?: number; nowAvailableUntil?: string | null };

export function useUnreadNavCounts(userId?: string) {
  const pathname = usePathname();
  const [result, setResult] = useState<{ userId: string; counts: Counts } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const viewerId = userId;
    let availabilityEnds = 0;
    let refreshing = false;

    async function refresh() {
      if (refreshing || document.visibilityState !== "visible") return;
      refreshing = true;
      try {
        if (pathname !== "/now" && availabilityEnds > Date.now()) {
          await fetch("/api/now/reconcile", { method: "POST", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]) }).catch(() => null);
        }
        const response = await fetch("/api/nav-counts", { cache: "no-store", signal: controller.signal });
        if (!response.ok || controller.signal.aborted) return;
        const counts: Counts = await response.json();
        availabilityEnds = counts.nowAvailableUntil ? Date.parse(counts.nowAvailableUntil) : 0;
        if (!controller.signal.aborted) setResult({ userId: viewerId, counts });
      } catch {
        // Keep the last successful counts when a refresh fails.
      } finally {
        refreshing = false;
      }
    }

    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("syncup:counts-refresh", refresh);

    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("syncup:counts-refresh", refresh);
    };
  }, [pathname, userId]);

  return result?.userId === userId ? result?.counts ?? null : null;
}
