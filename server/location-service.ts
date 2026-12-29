import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cityForVenue } from "@/lib/discover";
import { localCitySuggestions, validPoint, type LocationMode, type LocationSuggestion, type SelectedLocation } from "@/lib/location";

type Lookup = { query: string; mode: LocationMode; city?: string; countryCode?: string; exact?: boolean };
export type LookupResult = { suggestions: LocationSuggestion[]; issue?: "unavailable" | "quota" | "rate" };
type Provider = (options: Lookup, signal: AbortSignal) => Promise<SelectedLocation[]>;

const secret = () => {
  const key = process.env.LOCATION_SELECTION_SECRET?.trim();
  return key && /^[a-f0-9]{64}$/i.test(key) ? key : undefined;
};
const sign = (value: string, key: string) => createHmac("sha256", Buffer.from(key, "hex")).update(value).digest("base64url");

function selectionReceipt(location: SelectedLocation, userId: string, key: string) {
  const body = Buffer.from(JSON.stringify({ location, userId, expires: Date.now() + 7_200_000 })).toString("base64url");
  return `${body}.${sign(body, key)}`;
}

export function verifiedLocation(receipt: unknown, userId: string, mode: LocationMode): SelectedLocation | null {
  const key = secret();
  if (!key || typeof receipt !== "string" || receipt.length > 4096) return null;
  const [body, signature, extra] = receipt.split(".");
  if (!body || !signature || extra !== undefined) return null;
  const actual = Buffer.from(signature);
  const expected = Buffer.from(sign(body, key));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return parsed.userId === userId && parsed.location?.mode === mode && parsed.expires > Date.now() ? parsed.location : null;
  } catch { return null; }
}

function trimmed(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function projectGeoapifyResult(raw: unknown, mode: LocationMode): SelectedLocation | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const kind = row.result_type;
  const name = trimmed(row.name || row.address_line1 || row.city, 140);
  const matchedCity = trimmed(row.city || (kind === "city" ? row.name : null), 100);
  const country = trimmed(row.country, 100);
  const countryCode = trimmed(row.country_code, 2).toLowerCase();
  const city = cityForVenue(matchedCity, countryCode)?.name ?? matchedCity;
  if (!country || !/^[a-z]{2}$/.test(countryCode) || !city) return null;
  const providerId = trimmed(row.place_id, 300);
  const credit = row.datasource && typeof row.datasource === "object"
    ? trimmed((row.datasource as Record<string, unknown>).attribution, 140) : "";
  if (!providerId) return null;
  if (mode === "city") return kind === "city"
    ? { mode, name: city, city, country, countryCode, address: `${city}, ${country}`, source: "geoapify", providerId, credit } : null;
  if (!name || typeof row.lat !== "number" || typeof row.lon !== "number") return null;
  const point = { latitude: row.lat, longitude: row.lon };
  const address = trimmed(row.formatted, 255);
  if (!address || !validPoint(point)) return null;
  const exact = ["amenity", "building"].includes(String(kind)) || (kind === "street" && Boolean(row.housenumber));
  if (!exact && kind !== "street") return null;
  const venueCategory = trimmed(row.category, 100);
  const publicVenue = kind === "amenity" && Boolean(trimmed(row.name, 140))
    && /^(catering|commercial|entertainment|leisure|sport|tourism|education|cultural)(\.|$)/i.test(venueCategory)
    && !/\b(private|residential|accommodation|childcare|kindergarten|residence|hotel|motel|guest_house)\b/i.test(venueCategory);
  return { mode, name, address, city, country, countryCode, source: "geoapify", providerId, credit, ...(exact && { point }),
    ...(publicVenue && { publicVenue: true }) };
}

class QuotaError extends Error {}
const geoapify: Provider = async (options, signal) => {
  const key = process.env.GEOAPIFY_API_KEY?.trim();
  if (!key) throw new Error("Provider unavailable");
  const target = new URL(options.exact ? "https://api.geoapify.com/v1/geocode/search" : "https://api.geoapify.com/v1/geocode/autocomplete");
  target.search = new URLSearchParams({ text: options.query, format: "json", limit: "7", apiKey: key }).toString();
  if (options.mode === "city") target.searchParams.set("type", "city");
  const city = cityForVenue(options.city, options.countryCode);
  const biases = [city && `proximity:${city.center.longitude},${city.center.latitude}`, options.countryCode && `countrycode:${options.countryCode}`].filter(Boolean);
  if (biases.length) target.searchParams.set("bias", biases.join("|"));
  const result = await fetch(target, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]) });
  if (result.status === 429 || result.status === 402) throw new QuotaError();
  if (!result.ok) throw new Error("Provider unavailable");
  const body = await result.json();
  return Array.isArray(body.results)
    ? body.results.flatMap((entry: unknown) => projectGeoapifyResult(entry, options.mode) ?? []) : [];
};

type Budget = { users: Map<string, number[]>; requests: number[]; day: string; today: number; cooldown: number };
const globals = globalThis as typeof globalThis & { irlLocationBudget?: Budget };
const budget: Budget = globals.irlLocationBudget ??= { users: new Map(), requests: [], day: "", today: 0, cooldown: 0 };

function reserve(userId: string, now: number) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (day !== budget.day) { budget.day = day; budget.today = 0; }
  if (budget.cooldown > now || budget.today >= 1500) return "quota";
  budget.requests = budget.requests.filter((at) => at > now - 1000);
  for (const [id, calls] of budget.users) {
    if ((calls.at(-1) ?? 0) <= now - 60_000) budget.users.delete(id);
  }
  const user = (budget.users.get(userId) ?? []).filter((at) => at > now - 60_000);
  if (user.length >= 24 || budget.requests.length >= 4 || budget.users.size >= 2000) return "rate";
  budget.users.set(userId, [...user, now]);
  budget.requests.push(now);
  budget.today++;
  return undefined;
}

export async function suggestLocations(userId: string, options: Lookup, signal: AbortSignal, provider = geoapify): Promise<LookupResult> {
  const local = options.mode === "city" ? localCitySuggestions(options.query) : [];
  const fallback = (issue: LookupResult["issue"]): LookupResult => ({ suggestions: local, issue });
  const key = secret();
  if (!key || !process.env.GEOAPIFY_API_KEY?.trim()) return fallback("unavailable");
  const issue = reserve(userId, Date.now());
  if (issue) return fallback(issue);
  try {
    const items = await provider(options, signal);
    const unique = items.filter((item, index) => items.findIndex((entry) => entry.providerId === item.providerId) === index);
    if (options.mode === "place" && options.city) {
      const inCity = (item: SelectedLocation) => item.city.toLowerCase() === options.city?.toLowerCase()
        && (!options.countryCode || item.countryCode === options.countryCode);
      unique.sort((left, right) => Number(inCity(right)) - Number(inCity(left)));
    }
    const suggestions = unique.map((item) => ({ ...item, id: item.providerId!, receipt: selectionReceipt(item, userId, key) }));
    return { suggestions: suggestions.length ? suggestions : local };
  } catch (error) {
    if (error instanceof QuotaError) {
      budget.cooldown = Date.now() + 60_000;
      return fallback("quota");
    }
    return fallback("unavailable");
  }
}

export function checkCityInput(userId: string, city: string, country: string, receipt: unknown, previous?: { city: string | null; country: string | null } | null) {
  if (!city && !country) return true;
  if (city === (previous?.city ?? "") && country === (previous?.country ?? "")) return true;
  if (localCitySuggestions(city).some((entry) => entry.city === city && entry.country === country)) return true;
  const choice = verifiedLocation(receipt, userId, "city");
  const venue = choice ? null : verifiedLocation(receipt, userId, "place");
  return Boolean((choice ?? venue)?.city === city && (choice ?? venue)?.country === country);
}

export function readCityForm(form: FormData, userId: string, previous?: { city: string | null; country: string | null }) {
  const city = String(form.get("city") ?? previous?.city ?? "").trim();
  const country = String(form.get("country") ?? previous?.country ?? "").trim();
  if (city.length > 100 || country.length > 100 || !checkCityInput(userId, city, country, form.get("cityReceipt"), previous)) return null;
  return { city: city || null, country: country || null };
}
