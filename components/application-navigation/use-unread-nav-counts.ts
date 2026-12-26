"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Counts = { messagesUnreadCount: number; activityUnreadCount: number };

export function useUnreadNavCounts(userId?: string) {
  const pathname = usePathname();
  const [result, setResult] = useState<{ userId: string; counts: Counts } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const viewerId = userId;

    async function refresh() {
      try {
        const response = await fetch("/api/nav-counts", { cache: "no-store", signal: controller.signal });
        if (!response.ok || controller.signal.aborted) return;
        const counts: Counts = await response.json();
        if (!controller.signal.aborted) setResult({ userId: viewerId, counts });
      } catch {
        // Keep the last successful counts when a refresh fails.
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
