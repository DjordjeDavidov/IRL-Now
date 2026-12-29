import { cityForVenue, discoverCities, type Coordinates } from "@/lib/discover";

export type LocationMode = "city" | "place";
export type SelectedLocation = {
  mode: LocationMode; name: string; address: string; city: string; country: string; countryCode: string;
  point?: Coordinates; providerId?: string; source: "geoapify" | "catalog"; credit?: string; publicVenue?: boolean;
};
export type LocationSuggestion = SelectedLocation & { receipt?: string; id: string };
export type PublicLocationDetails = {
  name?: string; address?: string; countryCode?: string; providerId?: string; credit?: string;
  source: "manual" | "geoapify"; verification: "host-confirmed" | "provider-selected";
};

export function validPoint(point: Coordinates) {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

export function localCitySuggestions(query: string): LocationSuggestion[] {
  const folded = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return discoverCities.filter(({ aliases }) => aliases.some((name) => folded(name).startsWith(folded(query))))
    .map(({ id, name }) => ({
      id, name, city: name, address: `${name}, Serbia`, country: "Serbia", countryCode: "rs",
      mode: "city", source: "catalog",
    }));
}

export function discoveryCityFilter(city: string, country: string, countryCode: string) {
  return cityForVenue(city, countryCode)?.id ?? `place:${city}|${country}`;
}

export function locationLinks(address: string, point?: Coordinates | null) {
  const destination = point && validPoint(point) ? `${point.latitude},${point.longitude}` : address;
  const params = (values: Record<string, string>) => new URLSearchParams(values).toString();
  return {
    map: `https://www.google.com/maps/search/?${params({ api: "1", query: destination })}`,
    google: `https://www.google.com/maps/dir/?${params({ api: "1", destination })}`,
    apple: `https://maps.apple.com/?${params({ daddr: destination })}`,
    waze: `https://waze.com/ul?${params(point && validPoint(point) ? { ll: destination, navigate: "yes" } : { q: address })}`,
  };
}
