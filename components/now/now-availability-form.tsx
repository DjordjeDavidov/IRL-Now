"use client";

import { Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setNowAvailability } from "@/actions/now-mode";
import { normalizeInterest, nowCities, type CatalogInterest } from "@/lib/now-mode";
import type { readNowAvailability } from "@/server/now-view";
import { NowControls } from "./now-controls";
import { InterestPicker } from "./interest-picker";
import styles from "./now.module.css";

type Availability = Awaited<ReturnType<typeof readNowAvailability>>["availability"];
const dateTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade" });

export function defaultAvailabilityCity(availability: Availability, profileCity: string | null) {
  const normalized = normalizeInterest(profileCity ?? "");
  return availability?.city || nowCities.find((item) => normalizeInterest(item.label) === normalized)?.id || "belgrade";
}

export function useAvailabilityTime(expiresAt: number | null) {
  const router = useRouter();
  const [clock, setClock] = useState<{ expiresAt: number; minutes: number } | null>(null);
  useEffect(() => {
    if (expiresAt === null) return;
    const deadline = expiresAt;
    function update() {
      const minutes = Math.max(0, Math.ceil((deadline - Date.now()) / 60_000));
      setClock({ expiresAt: deadline, minutes });
      if (minutes === 0) {
        window.clearInterval(interval);
        router.refresh();
      }
    }
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt, router]);
  return clock && clock.expiresAt === expiresAt ? clock.minutes : null;
}

export function NowAvailabilityForm({ active, availability, catalog, profileCity, onCityChange }: {
  active: boolean; availability: Availability; catalog: CatalogInterest[]; profileCity: string | null; onCityChange?: (city: string) => void;
}) {
  const [city, setCity] = useState(() => defaultAvailabilityCity(availability, profileCity));
  const [area, setArea] = useState(availability?.area || "center");
  const [duration, setDuration] = useState("60");
  const [mode, setMode] = useState(availability?.mode ?? "BOTH");
  const minutes = useAvailabilityTime(active && availability ? availability.expires_at.getTime() : null);
  return <div className={styles.availabilityForm}>
    {active && <><p className={styles.eyebrow}><Clock size={16} aria-hidden />
      {minutes !== null ? `${minutes} min remaining` : `Available until ${dateTime.format(availability!.expires_at)}`}</p>
      <NowControls action={setNowAvailability} controls={[{ operation: "extend", label: "Extend 1 hour" }, { operation: "stop", label: "Stop availability" }]} />
    </>}
    <details open={!active}><summary>{active ? "Change availability preferences" : "Choose when and how"}</summary>
      <NowControls action={setNowAvailability} controls={[{ operation: "activate", label: active ? "Update availability" : "Go available", primary: true }]}>
        <div className={styles.filters}>
          <label>Available for<select name="duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="60">1 hour</option><option value="180">3 hours</option><option value="today">Today</option><option value="custom">Custom duration</option>
          </select></label>
          {duration === "custom" && <label>Minutes<input type="number" name="custom" min={30} max={360} defaultValue={90} required /></label>}
          <label>Meet<select name="mode" value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="BOTH">Online and in person</option><option value="IN_PERSON">In person</option><option value="ONLINE">Online</option>
          </select></label>
        </div>
        {mode === "ONLINE" ? <><input type="hidden" name="city" value="" /><input type="hidden" name="area" value="" /><input type="hidden" name="travel" value="0" /></>
          : <div className={styles.filters}>
            <label>City<select name="city" value={city} onChange={(event) => { setCity(event.target.value); setArea("center"); onCityChange?.(event.target.value); }}>
              {nowCities.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
            </select></label>
            <label>Approximate area<select name="area" value={area} onChange={(event) => setArea(event.target.value)}>
              {nowCities.find((item) => item.id === city)?.area.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Travel limit (km)<input name="travel" type="number" min={0} max={20} defaultValue={availability?.travel_km ?? 5} required /></label>
          </div>}
        {mode === "ONLINE" ? <input type="hidden" name="setting" value="ANY" /> : <label>Setting<select name="setting" defaultValue={availability?.setting ?? "ANY"}>
          <option value="ANY">Any setting</option><option value="INDOOR">Indoor</option><option value="OUTDOOR">Outdoor</option>
        </select></label>}
        <label className={styles.check}><input type="checkbox" name="free_only" value="yes" defaultChecked={availability?.free_only} /> Free activities only</label>
        <label className={styles.check}><input type="checkbox" name="use_profile" value="yes" defaultChecked={availability?.use_profile ?? true} /> Use my profile interests</label>
        <p className={styles.muted}>Add specific interests to this session. Your exact location is never requested.</p>
        <InterestPicker catalog={catalog} name="now_interest" initial={availability?.interest_ids} limit={20} />
      </NowControls>
    </details>
  </div>;
}
