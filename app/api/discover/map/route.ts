import { NextResponse } from "next/server";
import { cityById, discoverCities, parseViewport, readDiscoverFilters } from "@/lib/discover";
import { getSessionUserId } from "@/lib/session";
import { hasPublicPlanLocations } from "@/server/activity-map-config";
import { getDiscoverMap } from "@/server/discover";

function response(data: object, status = 200, viewerId?: string) {
  return NextResponse.json(data, { status, headers: {
    "Cache-Control": "private, no-store",
    ...(viewerId && { "X-IRL-Map-Viewer": viewerId }),
  } });
}

export async function GET(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return response({ error: "Sign in to use Discover." }, 401);

  const params = new URL(request.url).searchParams;
  const filters = readDiscoverFilters(params);
  if (filters.city && !cityById(filters.city)) return response({ error: "The selected city is available in List." }, 400);
  const city = cityById(filters.city) ?? discoverCities[0];
  const bounds = parseViewport(params.get("bounds"), city.bounds);
  if (!bounds) return response({ error: "Choose an area within the selected city." }, 400);
  const ids = params.has("plans") ? (params.get("plans") ?? "").split(",").filter(Boolean) : undefined;
  if (ids && (ids.length > 18 || ids.some((id) => !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)))) {
    return response({ error: "These search results are unavailable." }, 400);
  }

  try {
    if (filters.layer === "moments" && !ids) {
      const { getMapMoments } = await import("@/server/moments");
      return response(await getMapMoments(userId, city, filters, bounds), 200, userId);
    }
    if (!await hasPublicPlanLocations()) return response({ venues: [], limited: false, unavailable: true }, 200, userId);
    return response(await getDiscoverMap(userId, filters, bounds, ids), 200, userId);
  } catch {
    return response({ error: "Map plans are unavailable. Try again or open List." }, 503);
  }
}
