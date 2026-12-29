import "server-only";

import { prisma } from "@/lib/prisma";

let capability: { until: number; check: Promise<boolean> } | undefined;
export function hasMonetization() {
  const now = Date.now();
  if (!capability || capability.until <= now) {
    const check = prisma.$queryRaw<{ ready: boolean }[]>`
      SELECT count(*) = 18 AS ready FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN (
        'ai_search_runs', 'ai_provider_attempts', 'ai_cache_days', 'membership_grants', 'subscription_events',
        'subscription_receipts', 'announcement_templates', 'announcement_dismissals', 'discovery_preferences',
        'affinity_feedback', 'saved_discover_searches', 'saved_search_deliveries', 'destination_event_approvals',
        'business_analytics_events', 'promotion_campaigns', 'promotion_reviews', 'promotion_ledger', 'promotion_feedback'
      )
    `.then(([row]) => row?.ready === true).catch(() => false);
    capability = { until: now + 15_000, check };
  }
  return capability.check;
}
