"use client";

import { useEffect, useState } from "react";
import { Marker, type Map as LibreMap } from "maplibre-gl";
import { pointInBounds, type Coordinates, type DiscoverCity, type MapVenue } from "@/lib/discover";
import { GeoMap } from "./geo-map";
import styles from "./discover.module.css";

export default function PublicLocationPicker({ city, pin, onPick, onVenue }: {
  city: DiscoverCity; pin: string; onPick: (point: Coordinates) => void; onVenue: (venue: MapVenue) => void;
}) {
  const [map, setMap] = useState<LibreMap | null>(null);
  const [venues, setVenues] = useState<MapVenue[]>([]);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const { west, south, east, north } = city.bounds;

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/discover/map?city=${city.id}&time=seven&bounds=${west},${south},${east},${north}`,
      { signal: controller.signal, cache: "no-store" }).then((res) => {
      if (!res.ok) return;
      return res.json().then((data: { venues: MapVenue[] }) => setVenues(data.venues));
    }).catch(() => { /* Manual public point selection remains available. */ });
    return () => controller.abort();
  }, [city.id, west, south, east, north]);

  useEffect(() => {
    if (!map) return;
    const click = (event: { lngLat: { lng: number; lat: number } }) => {
      const point = { longitude: event.lngLat.lng, latitude: event.lngLat.lat };
      if (pointInBounds(point, city.bounds)) {
        onPick(point);
        setSelected("");
        setNotice("Public meeting point selected.");
      } else setNotice("Pick a point within the city map.");
    };
    map.on("click", click);
    return () => { map.off("click", click); };
  }, [map, onPick, city.bounds]);

  useEffect(() => {
    if (!map || !pin) return;
    const [longitude, latitude] = pin.split(",").map(Number);
    if (!pointInBounds({ longitude, latitude }, city.bounds)) return;
    const marker = new Marker({ color: "#5143DA" }).setLngLat([longitude, latitude]).addTo(map);
    return () => { marker.remove(); };
  }, [map, pin, city.bounds]);

  return <div className={styles.picker}>
    {venues.length > 0 && <label className={styles.select}><span className="sr-only">Reuse a public venue</span>
      <select value={selected} onChange={(event) => {
        const venue = venues.find(({ id }) => id === event.currentTarget.value);
        if (!venue) return;
        setSelected(venue.id);
        setNotice("Public venue selected.");
        onVenue(venue);
        map?.jumpTo({ center: [venue.point.longitude, venue.point.latitude], zoom: 15 });
      }}>
        <option value="">Reuse an upcoming plan’s public venue</option>
        {venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}
      </select>
    </label>}
    <GeoMap city={city} camera={{ ...city.center, zoom: 12 }} onReady={setMap} label={`Choose a public meeting point in ${city.name}`} />
    <button className={styles.chip} type="button" disabled={!map} onClick={() => {
      if (!map) return;
      const { lng, lat } = map.getCenter();
      const point = { longitude: lng, latitude: lat };
      if (!pointInBounds(point, city.bounds)) return;
      onPick(point);
      setSelected("");
      setNotice("Public meeting point selected.");
    }}>Use map center</button>
    <p className={styles.muted} role="status">{notice || "Select a point on the map, or pan and use the map center."}</p>
  </div>;
}
