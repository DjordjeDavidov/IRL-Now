"use client";

import { useEffect, useRef, useState } from "react";
import { Map as LibreMap, NavigationControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { basemapStyles, type MapCamera } from "@/lib/basemap";
import type { DiscoverCity } from "@/lib/discover";
import styles from "./discover.module.css";

export function GeoMap({ city, camera, onReady, onMove, label }: {
  city: DiscoverCity;
  camera: MapCamera;
  onReady: (map: LibreMap | null) => void;
  onMove?: (map: LibreMap) => void;
  label: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const initialCamera = useRef(camera);
  const events = useRef({ onReady, onMove });
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { events.current = { onReady, onMove }; }, [onReady, onMove]);
  useEffect(() => {
    if (!container.current) return;
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const style = () => {
      const preference = document.documentElement.dataset.theme;
      return preference === "dark" || (preference !== "light" && scheme.matches) ? basemapStyles.dark : basemapStyles.light;
    };
    const start = initialCamera.current;
    let map: LibreMap;
    try {
      setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      map = new LibreMap({
        container: container.current, style: style(), center: [start.longitude, start.latitude], zoom: start.zoom,
        minZoom: 10, maxZoom: 18, renderWorldCopies: false, dragRotate: false, pitchWithRotate: false,
        scrollZoom: false, maxBounds: [[city.bounds.west, city.bounds.south], [city.bounds.east, city.bounds.north]],
        transformRequest: (url) => ({ url, referrerPolicy: "no-referrer" }),
      });
    } catch {
      const failing = window.setTimeout(() => setError(true), 0);
      return () => window.clearTimeout(failing);
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.getCanvas().setAttribute("aria-label", label);
    let activeStyle = style();
    let basemapFailed = false;
    let timer: number | undefined;
    const waitForTiles = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setError(true), 14000);
    };
    waitForTiles();
    map.on("idle", () => {
      if (basemapFailed || !map.isStyleLoaded() || !map.areTilesLoaded()) return;
      window.clearTimeout(timer);
      setLoaded(true);
      setError(false);
    });
    map.on("error", (event) => {
      if (!map.getStyle()?.sources || /webgl|failed to fetch|networkerror/i.test(event.error?.message ?? "")) {
        basemapFailed = true;
        setError(true);
      }
    });
    map.on("webglcontextlost", () => setError(true));
    map.on("moveend", () => events.current.onMove?.(map));
    const changeStyle = () => {
      const next = style();
      if (next === activeStyle) return;
      activeStyle = next;
      basemapFailed = false;
      setLoaded(false);
      setError(false);
      waitForTiles();
      map.setStyle(next, { diff: false });
    };
    const theme = new MutationObserver(changeStyle);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    scheme.addEventListener("change", changeStyle);
    events.current.onReady(map);

    return () => {
      window.clearTimeout(timer);
      theme.disconnect();
      scheme.removeEventListener("change", changeStyle);
      events.current.onReady(null);
      map.remove();
    };
  }, [attempt, city, label]);

  return <div className={styles.geoShell}>
    <div ref={container} className={styles.geoCanvas} />
    {!loaded && !error && <p className={styles.geoNotice} role="status">Loading map…</p>}
    {error && <div className={styles.geoNotice} role="status">
      Map tiles or graphics are unavailable. <button type="button" onClick={() => { setError(false); setLoaded(false); setAttempt((value) => value + 1); }}>Retry map</button>
    </div>}
  </div>;
}
