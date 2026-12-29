"use client";

import { useMemo } from "react";
import type { HeatmapLayerSpecification, Map as LibreMap } from "maplibre-gl";
import { mapLayerIds } from "@/lib/basemap";
import { publicMomentHeatFeatures, publicPlanHeatFeatures, type MapVenue } from "@/lib/discover";
import { useMapGeoJson } from "./use-map-geojson";

const heatLayer: HeatmapLayerSpecification = {
  id: mapLayerIds.planHeat, type: "heatmap", source: mapLayerIds.planHeat,
  paint: {
    "heatmap-weight": 1,
    "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 38, 15, 58],
    "heatmap-intensity": 1.6,
    "heatmap-opacity": .82,
    "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"],
      0, "rgba(91,68,225,0)", .2, "rgba(137,106,255,.65)", .45, "#a275f2", .7, "#ed8a88", 1, "#ffc268"],
  },
};

export function PlanHeat({ map, venues, enabled }: { map: LibreMap | null; venues: MapVenue[]; enabled: boolean }) {
  const features = useMemo(() => publicPlanHeatFeatures(venues), [venues]);
  useMapGeoJson(map, heatLayer, features, false, enabled);
  return null;
}

const momentsLayer: HeatmapLayerSpecification = {
  ...heatLayer,
  id: mapLayerIds.momentsHeat, source: mapLayerIds.momentsHeat,
  paint: { ...heatLayer.paint, "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"],
    0, "rgba(20,160,163,0)", .2, "rgba(20,160,163,.58)", .6, "#47c89f", 1, "#f1e27c"] },
};

export function MomentsHeat({ map, venues, enabled }: { map: LibreMap | null; venues: MapVenue[]; enabled: boolean }) {
  const features = useMemo(() => publicMomentHeatFeatures(venues), [venues]);
  useMapGeoJson(map, momentsLayer, features, false, enabled);
  return null;
}
