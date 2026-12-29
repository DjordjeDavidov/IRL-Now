export type Coordinates = { longitude: number; latitude: number };
export type Viewport = { west: number; south: number; east: number; north: number };

export const discoverCities = [
  { id: "belgrade", name: "Belgrade", aliases: ["Belgrade", "Beograd", "Београд"], zone: "Europe/Belgrade",
    center: { longitude: 20.4573, latitude: 44.8125 }, bounds: { west: 20.19, south: 44.61, east: 20.72, north: 45.02 } },
  { id: "novi-sad", name: "Novi Sad", aliases: ["Novi Sad", "Нови Сад"], zone: "Europe/Belgrade",
    center: { longitude: 19.8335, latitude: 45.2671 }, bounds: { west: 19.63, south: 45.15, east: 20.03, north: 45.39 } },
  { id: "nis", name: "Niš", aliases: ["Niš", "Nis", "Ниш"], zone: "Europe/Belgrade",
    center: { longitude: 21.8958, latitude: 43.3209 }, bounds: { west: 21.7, south: 43.19, east: 22.09, north: 43.44 } },
] as const;
export type DiscoverCity = (typeof discoverCities)[number];

export const discoverTimes = [
  { id: "today", label: "Today" }, { id: "tomorrow", label: "Tomorrow" },
  { id: "two", label: "Next 2 days" }, { id: "seven", label: "Next 7 days" },
] as const;
export type DiscoverTime = (typeof discoverTimes)[number]["id"];

export function cityById(id: string | null | undefined) {
  return discoverCities.find((city) => city.id === id);
}

export function readCityFilter(value: string | null | undefined) {
  const builtIn = cityById(value);
  if (builtIn) return { name: builtIn.name, aliases: [...builtIn.aliases], country: "" };
  if (!value?.startsWith("place:")) return undefined;
  const [name, country, extra] = value.slice(6).split("|");
  if (!name?.trim() || name.length > 100 || !country?.trim() || country.length > 100 || extra !== undefined
      || /[\u0000-\u001f\u007f]/.test(name + country)) return undefined;
  return { name, aliases: [name], country };
}

export function cityForVenue(name: string | null | undefined, country?: string | null) {
  if (country?.trim() && !/^(serbia|srbija|србија|rs)$/i.test(country.trim())) return undefined;
  return discoverCities.find((city) => city.aliases.some((alias) => alias.toLowerCase() === name?.trim().toLowerCase()));
}

export function pointInBounds(point: Coordinates, bounds: Viewport) {
  return Number.isFinite(point.longitude) && Number.isFinite(point.latitude)
    && point.longitude >= bounds.west && point.longitude <= bounds.east
    && point.latitude >= bounds.south && point.latitude <= bounds.north;
}

export function parseViewport(input: string | null, scope: Viewport): Viewport | null {
  const parts = input?.split(",") ?? [];
  if (parts.length !== 4 || parts.some((part) => part.trim() === "")) return null;
  const [west, south, east, north] = parts.map(Number);
  if (![west, south, east, north].every(Number.isFinite) || west >= east || south >= north
      || west < -180 || east > 180 || south < -90 || north > 90) return null;
  const bounds = { west: Math.max(west, scope.west), south: Math.max(south, scope.south),
    east: Math.min(east, scope.east), north: Math.min(north, scope.north) };
  return bounds.west < bounds.east && bounds.south < bounds.north ? bounds : null;
}

export function parsePublicPin(raw: string, venue: string, cityName: string, country: string, allowed: boolean) {
  if (!raw) return { point: null, error: null };
  const city = cityForVenue(cityName, country);
  const [lng, lat, extra] = raw.split(",");
  const point = { longitude: Number(lng), latitude: Number(lat) };
  if (!allowed || !city || !venue.trim() || !lng?.trim() || !lat?.trim() || extra !== undefined || !pointInBounds(point, city.bounds)) {
    return { point: null, error: "Choose a public meeting point inside the selected map city, or remove the pin." };
  }
  return { point, error: null };
}

export function discoverDayWindow(now: Date, zone: string, time: DiscoverTime) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const year = Number(parts.find(({ type }) => type === "year")?.value);
  const month = Number(parts.find(({ type }) => type === "month")?.value);
  const day = Number(parts.find(({ type }) => type === "day")?.value);
  const offset = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "longOffset" });
  function midnight(days: number) {
    const wallTime = Date.UTC(year, month - 1, day + days);
    const offsetAt = (value: number) => {
      const name = offset.formatToParts(value).find(({ type }) => type === "timeZoneName")?.value;
      const match = name?.match(/([+-])(\d{2}):(\d{2})/);
      return match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) * 60000 : 0;
    };
    // Find the offset at the target midnight, including when the range crosses a DST transition.
    return new Date(wallTime - offsetAt(wallTime - offsetAt(wallTime)));
  }
  return { start: time === "tomorrow" ? midnight(1) : now,
    end: midnight(time === "today" ? 1 : time === "seven" ? 7 : 2) };
}

export function formatDiscoverDate(iso: string, zone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export const discoverTabs = ["all", "people", "events", "communities"] as const;
export type DiscoverTab = (typeof discoverTabs)[number];
export type DiscoverFilters = { tab: DiscoverTab; view: "list" | "map"; layer?: "moments"; q: string; city: string; category: string; time: DiscoverTime | ""; page: number };

export function readDiscoverFilters(params: URLSearchParams): DiscoverFilters {
  const tab = params.get("tab") === "plans" ? "events" : params.get("tab");
  const time = params.get("time");
  const category = params.get("category") ?? "";
  const city = params.get("city") ?? "";
  return {
    tab: discoverTabs.find((value) => value === tab) ?? "all",
    view: params.get("view") === "map" && (!city || cityById(city)) ? "map" : "list",
    ...(params.get("layer") === "moments" && { layer: "moments" as const }),
    q: (params.get("q") ?? "").trim().slice(0, 500),
    city: readCityFilter(city) ? city : "",
    category: /^[a-z0-9][a-z0-9_-]{0,119}$/i.test(category) ? category : "",
    time: discoverTimes.find(({ id }) => id === time)?.id ?? "",
    page: Math.max(1, Math.min(4, Number.parseInt(params.get("page") ?? "", 10) || 1)),
  };
}

export function discoverHref(filters: DiscoverFilters) {
  const params = new URLSearchParams();
  if (filters.view === "map") params.set("view", filters.view);
  if (filters.layer === "moments") params.set("layer", filters.layer);
  if (filters.tab !== "all") params.set("tab", filters.tab);
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (filters.category) params.set("category", filters.category);
  if (filters.time) params.set("time", filters.time);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.size ? `/explore?${params}` : "/explore";
}

type DiscoverActivity = {
  id: string; title: string; image: string | null; category: string; categorySlug: string | null;
  startsAt: string; venue: string | null; city: string | null;
};

export type DiscoverBusinessEvent = DiscoverActivity & {
  type: "business-event"; businessId: string; timezone: string; price: string | null;
};

export type DiscoverPlan = DiscoverBusinessEvent | (DiscoverActivity & {
  type: "plan"; count: number; capacity: number | null; full: boolean;
  participation?: "Hosting" | "Going";
});
export type DiscoverPerson = {
  type: "person"; id: string; username: string; name: string; image: string | null; city: string | null;
  match: number; interests: string[]; connection?: import("@/lib/connections").ConnectionState;
};
export type DiscoverCommunity = {
  type: "community"; id: string; slug: string; name: string; image: string | null; city: string | null;
  category: string; count: number; description: string | null;
};
export type MapPlan = DiscoverPlan & { point: Coordinates };
export type MapMoment = Omit<DiscoverActivity, "startsAt"> & { type: "moment"; point: Coordinates; publishedAt: string; expiresAt: string };
export type MapItem = MapPlan | MapMoment;
export type MapVenue = { id: string; name: string; point: Coordinates; plans: MapItem[] };

export const mapItemExpiry = (item: MapItem) => Date.parse(item.type === "moment" ? item.expiresAt : item.startsAt);

export function publicPlanHeatFeatures(venues: MapVenue[]) {
  return {
    type: "FeatureCollection" as const,
    features: venues.flatMap(({ plans }) => plans.filter(({ type }) => type === "plan").map(({ point }) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [point.longitude, point.latitude] },
      properties: {},
    }))),
  };
}

export function publicMomentHeatFeatures(venues: MapVenue[]) {
  return {
    type: "FeatureCollection" as const,
    features: venues.flatMap(({ plans }) => plans.filter(({ type }) => type === "moment").map(({ point }) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [point.longitude, point.latitude] },
      properties: {},
    }))),
  };
}

export function groupMapVenues(plans: MapItem[]): MapVenue[] {
  const venues: MapVenue[] = [];
  const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
  for (const plan of plans) {
    const name = plan.venue?.trim();
    if (!name) continue;
    const venue = venues.find((venue) =>
      nameKey(venue.name) === nameKey(name)
      && Math.hypot((venue.point.latitude - plan.point.latitude) * 111_000,
        (venue.point.longitude - plan.point.longitude) * 111_000 * Math.cos(plan.point.latitude * Math.PI / 180)) <= 75);
    if (venue) venue.plans.push(plan);
    else venues.push({ id: plan.id, name, point: plan.point, plans: [plan] });
  }
  return venues;
}
