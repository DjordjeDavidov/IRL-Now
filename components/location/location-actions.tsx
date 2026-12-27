"use client";

import { useState } from "react";
import type { Coordinates } from "@/lib/discover";
import { locationLinks } from "@/lib/location";
import { LocationAttribution } from "./location-picker";
import styles from "./location.module.css";

export function LocationActions({ address, point, external, credit }: {
  address: string; point?: Coordinates | null; external: boolean; credit?: string;
}) {
  const [copy, setCopy] = useState<"copied" | "manual" | "">("");
  const urls = external ? locationLinks(address, point) : null;
  return <div>
    <div className={styles.actions} aria-label="Location actions">
      {urls && <>
        <a href={urls.map} target="_blank" rel="noopener noreferrer">View on map</a>
        <details><summary>Get directions</summary><div>
          <a href={urls.google} target="_blank" rel="noopener noreferrer">Google Maps</a>
          <a href={urls.apple} target="_blank" rel="noopener noreferrer">Apple Maps</a>
          <a href={urls.waze} target="_blank" rel="noopener noreferrer">Waze</a>
        </div></details>
      </>}
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(address); setCopy("copied"); }
        catch { setCopy("manual"); }
      }}>Copy address</button>
    </div>
    {copy === "copied" && <small role="status">Address copied.</small>}
    {copy === "manual" && <input aria-label="Select and copy this address" readOnly value={address} onFocus={(event) => event.currentTarget.select()} />}
    {credit !== undefined && <LocationAttribution credit={credit} />}
  </div>;
}
