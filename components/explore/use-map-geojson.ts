"use client";

import { useEffect, useRef } from "react";
import type { FeatureCollection } from "geojson";
import type { GeoJSONSource, LayerSpecification, Map as LibreMap } from "maplibre-gl";

export function useMapGeoJson(
  map: LibreMap | null, layer: LayerSpecification, data: FeatureCollection, clustered = false, visible = true,
) {
  const current = useRef({ data, visible });
  const sync = useRef<(() => void) | null>(null);

  useEffect(() => {
    current.current = { data, visible };
    sync.current?.();
  }, [data, visible]);

  useEffect(() => {
    if (!map) return;
    const id = layer.id;
    let geometry = "";
    let input: FeatureCollection | undefined;
    let shown: boolean | undefined;

    function update() {
      if (!map) return;
      const { data, visible } = current.current;
      let source = map.getSource<GeoJSONSource>(id);
      if (!source) {
        if (!map.isStyleLoaded()) return;
        map.addSource(id, { type: "geojson", data, ...(clustered && { cluster: true, clusterRadius: 48, clusterMaxZoom: 14 }) });
        map.addLayer(layer);
        source = map.getSource<GeoJSONSource>(id);
        geometry = JSON.stringify(data);
        input = data;
        shown = undefined;
      }
      if (source && data !== input) {
        const signature = JSON.stringify(data);
        if (geometry !== signature) source.setData(data);
        geometry = signature;
        input = data;
      }
      if (shown !== visible && map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
        shown = visible;
      }
    }

    sync.current = update;
    update();
    map.on("style.load", update);
    map.on("idle", update);
    return () => {
      sync.current = null;
      map.off("style.load", update);
      map.off("idle", update);
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
    };
  }, [map, layer, clustered]);
}
