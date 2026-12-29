"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Building2, CalendarDays, Crosshair, MapPin, Users, X } from "lucide-react";
import { Marker, type CircleLayerSpecification, type GeoJSONSource, type Map as LibreMap } from "maplibre-gl";
import { mapLayerIds, restoredMapCamera, type MapCamera } from "@/lib/basemap";
import { discoverHref, formatDiscoverDate, parseViewport, pointInBounds, type DiscoverCity, type DiscoverFilters, type MapVenue, type Viewport } from "@/lib/discover";
import { categoryPhoto, PlanCover } from "@/components/plans/plan-media";
import { DiscoverPlanCard, planDiscoverLink } from "./discover-cards";
import { GeoMap } from "./geo-map";
import { MomentsHeat, PlanHeat } from "./plan-heat";
import { useMapPlans } from "./use-map-plans";
import { useMapGeoJson } from "./use-map-geojson";
import { LocationAttribution } from "@/components/location/location-picker";
import styles from "./discover.module.css";
import Link from "next/link";

function categoryMarker(category: string) {
  if (/gam|esport/.test(category)) return "🎮";
  if (/food|dining|cook/.test(category)) return "🍴";
  if (/film|movie|cinema/.test(category)) return "🎬";
  if (/music/.test(category)) return "♫";
  if (/sport|fitness|kart/.test(category)) return "🏁";
  if (/outdoor|hik|nature/.test(category)) return "⛰";
  return "📍";
}

function cameraKey(city: DiscoverCity) {
  return `irl:discover:camera:${city.id}`;
}

function visibleArea(map: LibreMap, city: DiscoverCity) {
  const b = map.getBounds();
  return parseViewport([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].join(","), city.bounds);
}

export default function DiscoverMap({ city, filters, aiPlans, back, canPin, viewerId, ttl }: {
  city: DiscoverCity; filters: DiscoverFilters; aiPlans?: string[]; back: string; canPin: boolean; viewerId: string; ttl: number;
}) {
  const [camera] = useState<MapCamera>(() => {
    if (typeof window === "undefined") return restoredMapCamera(null, city);
    try { return restoredMapCamera(sessionStorage.getItem(cameraKey(city)), city); }
    catch { return restoredMapCamera(null, city); }
  });
  const [map, setMap] = useState<LibreMap | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [heat, setHeat] = useState(false);
  const [momentHeat, setMomentHeat] = useState(false);
  const moments = filters.layer === "moments";
  const layerHeat = moments ? momentHeat : heat;
  const time = filters.time || "two";
  const params = new URLSearchParams({ city: city.id, time });
  if (filters.category) params.set("category", filters.category);
  if (moments) {
    params.set("layer", "moments");
    params.delete("time");
    if (filters.q) params.set("q", filters.q);
  } else if (aiPlans) params.set("plans", [...new Set(aiPlans)].sort().join(","));
  else if (filters.q) params.set("q", filters.q);
  const data = useMapPlans({ viewerId, city, viewport, enabled: canPin, query: params.toString(), time, ttl, retry });
  const venues = data.venues;
  const nearby = venues.flatMap((venue) => venue.plans.filter((plan) => viewport && pointInBounds(plan.point, viewport)));
  const selected = venues.find((venue) => venue.id === selectedId);
  const hovered = venues.find((venue) => venue.id === hoverId);
  const list = moments ? `/moments?city=${city.id}` : discoverHref({ ...filters, view: "list", tab: "events" });

  useEffect(() => {
    if (!map) return;
    const resized = () => setViewport(visibleArea(map, city));
    map.on("resize", resized);
    return () => { map.off("resize", resized); };
  }, [map, city]);

  function ready(instance: LibreMap | null) {
    setMap(instance);
    if (instance) setViewport(visibleArea(instance, city));
  }

  function move(map: LibreMap) {
    setViewport(visibleArea(map, city));
    const { lng, lat } = map.getCenter();
    try {
      sessionStorage.setItem(cameraKey(city), JSON.stringify({ longitude: lng, latitude: lat, zoom: map.getZoom() }));
    } catch { /* The map works when browser storage is unavailable. */ }
  }

  return <section aria-label={`${moments ? "Moments" : "Plan"} map for ${city.name}`}>
    <div className={styles.mapLayout}>
      <div className={styles.mapFrame}>
        <GeoMap city={city} camera={camera} onReady={ready} onMove={move} label={`Map of ${city.name}`} />
        <PlanHeat map={map} venues={venues} enabled={!moments && heat} />
        <MomentsHeat map={map} venues={venues} enabled={moments && momentHeat} />
        <VenueMarkers map={map} venues={venues} selected={selectedId} onHover={setHoverId} onSelect={setSelectedId} />
        <button className={styles.recenter} type="button" aria-label={`Center map on ${city.name}`} onClick={() => {
          map?.jumpTo({ center: [city.center.longitude, city.center.latitude], zoom: 12 });
        }}><Crosshair aria-hidden="true" /></button>
        <div className={styles.mapLegend}>
          <label><input type="checkbox" checked={layerHeat} onChange={(event) => (moments ? setMomentHeat : setHeat)(event.target.checked)} />
            {moments ? "Moments heat" : "Plans heat"}</label>
          {layerHeat && (nearby.some((item) => item.type === (moments ? "moment" : "plan"))
            ? <span className={styles.heatScale} data-moments={moments}>Fewer {moments ? "Moments" : "plans"} <i aria-hidden="true" /> More</span>
            : <span role="status">{canPin && !data.ready && !data.denied ? "Finding public activity…" : "Nothing to show in this area"}</span>)}
        </div>
        {hovered && hovered.id !== selectedId && <div className={styles.hoverPreview} aria-hidden="true">
          <strong>{hovered.name}</strong><p>{hovered.plans[0].title}</p>
        </div>}
      </div>
      <aside className={styles.mapPanel} data-moment-detail={moments && Boolean(selected)} aria-label="Venue details">
        {selected ? (
          <>
            <div className={styles.venueHeading}>
              <h2>{selected.name}</h2>
              <button type="button" className={styles.icon} aria-label="Close venue details" onClick={() => setSelectedId(null)}><X aria-hidden="true" /></button>
            </div>
            <p className={styles.muted}>{moments ? "Recent Moments at this venue" : "Upcoming at this venue"}</p>
            {selected.plans.map((plan) => <div key={plan.id} className={styles.preview}>
              <PlanCover url={plan.image} category={plan.categorySlug} className={styles.previewImage} />
              <div>
                <p className={styles.context}>{plan.category}</p>
                <h3>{plan.title}</h3>
                <p><CalendarDays aria-hidden="true" />{formatDiscoverDate(plan.type === "moment" ? plan.publishedAt : plan.startsAt, plan.type === "business-event" ? plan.timezone : city.zone)}</p>
                {plan.type === "business-event" ? <p><Building2 aria-hidden="true" />Business event{plan.price && ` · ${plan.price}`}</p> : plan.type === "plan" ? <p><Users aria-hidden="true" />{plan.count}{plan.capacity === null ? " going" : `/${plan.capacity} going`}
                  {plan.full ? " · Full" : plan.capacity !== null ? ` · ${Math.max(0, plan.capacity - plan.count)} spots left` : ""}
                </p> : null}
                {plan.type === "plan" && plan.participation && <span className={styles.badge}>{plan.participation}</span>}
                {plan.type === "moment" ? <div className={styles.chips}><Link className={styles.primary} href={`/posts/${plan.id}`}>View Moment</Link>
                  <Link className={styles.textLink} href={`/posts/${plan.id}#place`}>View place</Link></div>
                  : <Link className={styles.primary} href={planDiscoverLink(plan, back)} prefetch={false}>{plan.type === "business-event" ? "View event" : "View plan"} <ArrowRight aria-hidden="true" /></Link>}
              </div>
            </div>)}
          </>
        ) : (
          <>
            <MapPin className={styles.panelIcon} aria-hidden="true" />
            <h2>{moments ? "Moments" : "Plans"} around {city.name}</h2>
            <p className={styles.muted} role="status">{data.denied ? "Sign in again to see the map."
              : !canPin || data.unavailable ? "Public venue pins aren’t configured in this environment."
              : data.error ?? (nearby.length ? moments ? "Select a venue to see its recent Moments." : "Select a venue to see its upcoming plans and events."
                : data.ready ? "No results match this area and its filters." : "Loading map results…")}</p>
            {data.error && <button type="button" className={styles.chip} onClick={() => setRetry((value) => value + 1)}>Retry map</button>}
            <Link className={styles.textLink} href={list} scroll={false}>{moments ? "Browse Moments" : "Open list"} <ArrowRight aria-hidden="true" /></Link>
          </>
        )}
      </aside>
    </div>
    {data?.limited && <p className={styles.muted} role="status">Zoom in to see more results in a smaller area.</p>}
    {layerHeat && <p className={styles.muted}>{moments ? "Heat shows recent public Moments shared at venues." : "Heat shows upcoming public plans."} Heat measures posts or plans. It does not track people.</p>}
    {venues.length > 0 && <LocationAttribution />}
    {nearby.length > 0 && <details className={styles.mapResults}>
      <summary>{moments ? "Moments" : "Plans and events"} in this area</summary>
      <div className={styles.planGrid}>
        {nearby.map((plan) => plan.type === "moment" ? <Link className={styles.secondary} key={plan.id} href={`/posts/${plan.id}`}>{plan.title}</Link>
          : <DiscoverPlanCard key={plan.id} plan={plan} zone={city.zone} back={back} />)}
      </div>
    </details>}
  </section>;
}

const clusterLayer: CircleLayerSpecification = {
  id: mapLayerIds.venues, type: "circle", source: mapLayerIds.venues,
  paint: { "circle-radius": 16, "circle-opacity": 0 },
};

function VenueMarkers({ map, venues, selected, onHover, onSelect }: {
  map: LibreMap | null; venues: MapVenue[]; selected: string | null;
  onHover: (id: string | null) => void; onSelect: (id: string) => void;
}) {
  const byId = useMemo(() => new Map(venues.map((venue) => [venue.id, venue])), [venues]);
  const features = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: venues.map((venue) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [venue.point.longitude, venue.point.latitude] },
      properties: { venueId: venue.id },
    })),
  }), [venues]);
  useMapGeoJson(map, clusterLayer, features, true);

  const current = useRef({ byId, selected, onHover, onSelect });
  const drawRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    current.current = { byId, selected, onHover, onSelect };
    drawRef.current?.();
  }, [byId, selected, onHover, onSelect]);

  useEffect(() => {
    if (!map) return;
    const sourceId = mapLayerIds.venues;
    const markers = new Map<string, { marker: Marker; button: HTMLButtonElement }>();

    function draw() {
      if (!map || !map.getSource(sourceId) || !map.isSourceLoaded(sourceId)) return;
      const visible = new Set<string>();
      const bounds = map.getBounds();
      for (const feature of map.querySourceFeatures(sourceId)) {
        if (feature.geometry.type !== "Point") continue;
        const [longitude, latitude] = feature.geometry.coordinates;
        if (!bounds.contains([longitude, latitude])) continue;
        const { cluster_id: clusterId, point_count: count, venueId } = feature.properties;
        const cluster = typeof clusterId === "number";
        const id = cluster ? `cluster-${clusterId}` : String(venueId);
        const venue = current.current.byId.get(id);
        if (visible.has(id) || (!cluster && !venue)) continue;
        visible.add(id);

        let handle = markers.get(id);
        if (!handle) {
          const button = document.createElement("button");
          button.type = "button";
          const marker = new Marker({ element: button }).setLngLat([longitude, latitude]).addTo(map);
          handle = { marker, button };
          markers.set(id, handle);
        } else {
          const position = handle.marker.getLngLat();
          if (position.lng !== longitude || position.lat !== latitude) handle.marker.setLngLat([longitude, latitude]);
        }
        const { button } = handle;
        if (venue) {
          updateVenueButton(button, venue);
          button.setAttribute("aria-pressed", String(id === current.current.selected));
          button.onclick = () => current.current.onSelect(id);
          button.onpointerenter = (event) => { if (event.pointerType === "mouse") current.current.onHover(id); };
          button.onpointerleave = () => current.current.onHover(null);
        } else if (cluster) {
          const amount = String(count);
          if (button.textContent !== amount) button.textContent = amount;
          button.classList.add(styles.clusterMarker);
          button.setAttribute("aria-label", `Zoom in to ${count} venues`);
          button.onclick = async () => {
            try {
              const zoom = await map.getSource<GeoJSONSource>(sourceId)?.getClusterExpansionZoom(clusterId);
              if (zoom !== undefined) map.easeTo({ center: [longitude, latitude], zoom });
            } catch { /* Cluster membership can change before expansion completes. */ }
          };
        }
      }
      for (const [id, { marker }] of markers) {
        if (visible.has(id)) continue;
        marker.remove();
        markers.delete(id);
      }
    }

    drawRef.current = draw;
    map.on("idle", draw);
    draw();
    return () => {
      drawRef.current = null;
      map.off("idle", draw);
      for (const { marker } of markers.values()) marker.remove();
    };
  }, [map]);
  return null;
}

function updateVenueButton(button: HTMLButtonElement, venue: MapVenue) {
  const first = venue.plans[0];
  const photo = first.image || categoryPhoto(first.categorySlug);
  const icon = categoryMarker(first.categorySlug ?? "");
  const moment = first.type === "moment";
  const signature = JSON.stringify([venue.name, venue.plans.length, photo, icon, moment]);
  if (button.dataset.venue === signature) return;
  button.dataset.venue = signature;
  button.classList.add(styles.venueMarker);
  button.classList.toggle(styles.momentMarker, moment);
  button.setAttribute("aria-label", `${venue.name}, ${venue.plans.length} ${moment ? "Moments" : "plans and events"}`);
  button.replaceChildren();
  if (photo) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    button.append(image);
  }
  const name = document.createElement("span");
  name.textContent = moment ? (venue.plans.length > 1 ? String(venue.plans.length) : "") : venue.name;
  const category = document.createElement("b");
  category.textContent = icon;
  category.setAttribute("aria-hidden", "true");
  button.append(category, name);
}
