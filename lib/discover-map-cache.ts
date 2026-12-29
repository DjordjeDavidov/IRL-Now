import { mapItemExpiry, pointInBounds, type MapItem, type MapVenue, type Viewport } from "@/lib/discover";

export const mapRevisionCookie = "irl-discover-map-revision";

export type MapPlanResponse = { venues: MapVenue[]; limited: boolean; unavailable?: boolean };
export type MapArea = { id: string; bounds: Viewport };
export type MapAreaEntry = MapArea & { data: MapPlanResponse; fetchedAt: number };

const gridDepth = 3;

export function mapCacheTtl(value?: string) {
  const seconds = Number(value);
  return (seconds >= 30 && seconds <= 60 ? seconds : 45) * 1000;
}

export function mapBoundsParam(bounds: Viewport) {
  return [bounds.west, bounds.south, bounds.east, bounds.north].join(",");
}

function overlaps(a: Viewport, b: Viewport) {
  return a.west < b.east && a.east > b.west && a.south < b.north && a.north > b.south;
}

function subdivide({ id, bounds: { west, south, east, north } }: MapArea): MapArea[] {
  const middle = (west + east) / 2;
  const center = (south + north) / 2;
  return [
    { id: id + "0", bounds: { west, south, east: middle, north: center } },
    { id: id + "1", bounds: { west: middle, south, east, north: center } },
    { id: id + "2", bounds: { west, south: center, east: middle, north } },
    { id: id + "3", bounds: { west: middle, south: center, east, north } },
  ];
}

export function mapCoverage(
  city: Viewport, viewport: Viewport, entries: ReadonlyMap<string, MapAreaEntry>, now: number, ttl: number,
) {
  const requested: MapArea[] = [];
  const root: MapArea = { id: "city", bounds: city };
  let limited = false;
  let covered = true;
  const padding = .15;
  const width = viewport.east - viewport.west;
  const height = viewport.north - viewport.south;
  const padded = {
    west: viewport.west - width * padding, east: viewport.east + width * padding,
    south: viewport.south - height * padding, north: viewport.north + height * padding,
  };
  const refreshLead = Math.min(5000, ttl / 5);

  function visit(area: MapArea, depth: number) {
    const entry = entries.get(area.id);
    // A capped response is an overview. Query smaller, stable cells only in the area being explored.
    const zoomedIn = width <= (area.bounds.east - area.bounds.west) * .6
      && height <= (area.bounds.north - area.bounds.south) * .6;
    if (entry?.data.limited && depth < gridDepth && (depth === 0 || zoomedIn)) {
      for (const child of subdivide(area)) {
        if (overlaps(child.bounds, padded)) visit(child, depth + 1);
      }
      return;
    }
    const freshUntil = entry ? entry.fetchedAt + ttl : 0;
    if (freshUntil <= now + refreshLead) requested.push(area);
    if (overlaps(area.bounds, viewport)) {
      if (freshUntil <= now) covered = false;
      if (entry?.data.limited) limited = true;
    }
  }

  visit(root, 0);
  // Prefetch padding only when a visible area is missing. Panning within fresh
  // coverage should not request the next cell just because padding crosses it.
  return { root, requested: covered ? requested.filter((area) => overlaps(area.bounds, viewport)) : requested, covered, limited };
}

export function mapCachedPlans(entries: Iterable<MapAreaEntry>, now: number, ttl: number): MapItem[] {
  const ordered = [...entries].filter((entry) => entry.fetchedAt + ttl > now && !entry.data.unavailable)
    .sort((a, b) => b.fetchedAt - a.fetchedAt || b.id.length - a.id.length);
  const plans = new Map<string, MapItem>();
  const seen = new Set<string>();
  const newerComplete: Viewport[] = [];
  for (const entry of ordered) {
    for (const venue of entry.data.venues) {
      for (const plan of venue.plans) {
        if (seen.has(plan.id)) continue;
        seen.add(plan.id);
        // A newer complete overlapping snapshot supersedes an older result, including removals.
        if (mapItemExpiry(plan) > now && !newerComplete.some((bounds) => pointInBounds(plan.point, bounds))) {
          plans.set(plan.id, plan);
        }
      }
    }
    if (!entry.data.limited) newerComplete.push(entry.bounds);
  }
  return [...plans.values()].sort((a, b) => {
    const time = a.type === "moment" && b.type === "moment" ? Date.parse(b.publishedAt) - Date.parse(a.publishedAt) : mapItemExpiry(a) - mapItemExpiry(b);
    return time || a.id.localeCompare(b.id);
  });
}
