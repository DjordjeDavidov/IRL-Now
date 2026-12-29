import { DiscoverWorkspace } from "@/components/explore/discover-workspace";
import { BusinessEventSummary } from "@/components/business/business-public";
import { SavedSearchControl } from "@/components/monetization/membership-controls";
import styles from "@/components/monetization/commerce.module.css";
import { analyticsTicket } from "@/server/business-analytics";
import { destinationEvents } from "@/server/destinations";
import { getMembership } from "@/server/membership";
import { PlanShell } from "@/components/plans/plan-shell";
import { cityForVenue, readDiscoverFilters } from "@/lib/discover";
import { mapCacheTtl } from "@/lib/discover-map-cache";
import { prisma } from "@/lib/prisma";
import { hasPublicPlanLocations } from "@/server/activity-map-config";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getDiscoverList } from "@/server/discover";
import { interestCatalog } from "@/server/now-interests";
import { hasSocialFeed } from "@/server/social-schema";

export const metadata = { title: "Discover | IRL Now" };

export default async function ExplorePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(name, value);
  }
  const filters = readDiscoverFilters(query);
  const [categories, results, canPin, interests, canMoments, membership, destinations] = await Promise.all([
    prisma.activity_categories.findMany({ select: { name: true, slug: true }, orderBy: { name: "asc" } }),
    filters.view === "list" ? getDiscoverList(viewer.id, filters) : null,
    hasPublicPlanLocations(),
    interestCatalog(),
    hasSocialFeed(),
    filters.view === "list" ? getMembership(viewer.id).catch(() => null) : null,
    destinationEvents(viewer.id, viewer.profile?.country ?? null, filters).catch(() => []),
  ]);

  const measurements = Object.fromEntries((results?.plans ?? []).flatMap((plan) => {
    const ticket = plan.type === "business-event" && analyticsTicket(viewer.id, plan.id, "event");
    return ticket ? [[plan.id, ticket]] : [];
  }));
  return <PlanShell viewer={viewer}>
    <DiscoverWorkspace filters={filters} categories={categories} results={results} canPin={canPin} interests={interests} canMoments={canMoments}
      viewerId={viewer.id} mapTtl={mapCacheTtl(process.env.IRL_DISCOVER_MAP_CACHE_SECONDS)}
      defaultCity={cityForVenue(viewer.profile?.city, viewer.profile?.country)?.id} measurements={measurements} />
    {destinations.length > 0 && <section aria-labelledby="discover-destinations" className={styles.panel}>
      <h2 id="discover-destinations">Destination events</h2>
      {destinations.map((event) => <BusinessEventSummary key={event.id} event={event} ticket={analyticsTicket(viewer.id, event.id, "event")} />)}
    </section>}
    {membership?.premium && !filters.q.startsWith("@") && (filters.q || filters.city || filters.category || filters.time) &&
      <section aria-label="Save Discover filters" className={styles.panel}><SavedSearchControl terms={{ q: filters.q, city: filters.city, category: filters.category, time: filters.time }} /></section> }
  </PlanShell>;
}
