import type { Coordinates, DiscoverCity } from "@/lib/discover";
import { pointInBounds } from "@/lib/discover";

export const basemapStyles = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/fiord",
};

export const mapLayerIds = { venues: "irl-venues", planHeat: "irl-public-plans-heat", momentsHeat: "irl-public-moments-heat" };

export type MapCamera = Coordinates & { zoom: number };
export function restoredMapCamera(raw: string | null, city: DiscoverCity): MapCamera {
  if (raw) {
    try {
      const point: MapCamera = JSON.parse(raw);
      if (point && pointInBounds(point, city.bounds) && point.zoom >= 10 && point.zoom <= 18) return point;
    } catch { /* Use the city center if the saved viewport is unreadable. */ }
  }
  return { ...city.center, zoom: 12 };
}
