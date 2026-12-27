import { DiscoverWorkspace } from "@/components/explore/discover-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { cityForVenue, readDiscoverFilters } from "@/lib/discover";
import { mapCacheTtl } from "@/lib/discover-map-cache";
import { prisma } from "@/lib/prisma";
import { hasPublicPlanLocations } from "@/server/activity-map-config";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getDiscoverList } from "@/server/discover";
import { interestCatalog } from "@/server/now-interests";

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
  const [categories, results, canPin, interests] = await Promise.all([
    prisma.activity_categories.findMany({ select: { name: true, slug: true }, orderBy: { name: "asc" } }),
    filters.view === "list" ? getDiscoverList(viewer.id, filters) : null,
    hasPublicPlanLocations(),
    interestCatalog(),
  ]);

  return <PlanShell viewer={viewer}>
    <DiscoverWorkspace filters={filters} categories={categories} results={results} canPin={canPin} interests={interests}
      viewerId={viewer.id} mapTtl={mapCacheTtl(process.env.IRL_DISCOVER_MAP_CACHE_SECONDS)}
      defaultCity={cityForVenue(viewer.profile?.city, viewer.profile?.country)?.id} />
  </PlanShell>;
}
