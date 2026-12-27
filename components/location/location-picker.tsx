"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { localCitySuggestions, type LocationMode, type LocationSuggestion } from "@/lib/location";
import styles from "./location.module.css";

type Props = {
  id?: string; mode: LocationMode; value: string; label?: string; name?: string; className?: string;
  placeholder?: string; invalid?: boolean; describedBy?: string; city?: string; countryCode?: string;
  onChange: (value: string) => void;
  onSelect: (selection: LocationSuggestion) => void;
};

type Lookup = { query: string; suggestions: LocationSuggestion[]; issue?: string };

export function LocationAttribution({ credit }: { credit?: string }) {
  return <small className={styles.credit}>
    Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a>
    {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    {credit && !/openstreetmap/i.test(credit) ? ` · ${credit}` : ""}
  </small>;
}

export function LocationPicker({ id, mode, value, label, name, className, placeholder, invalid, describedBy, city, countryCode, onChange, onSelect }: Props) {
  const uid = useId();
  const listId = `${uid}-locations`;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [exact, setExact] = useState(false);
  const [result, setResult] = useState<Lookup | null>(null);
  const query = value.trim();
  const lookup = open && query.length >= 3 && query.length <= 160;
  const lookupKey = JSON.stringify([query, mode, city, countryCode, exact]);
  const current = result?.query === lookupKey ? result : null;
  const items = current?.suggestions ?? [];

  useEffect(() => {
    if (!lookup) return;
    const request = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/locations", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: request.signal,
          body: JSON.stringify({ mode, query, city, countryCode, exact }),
        });
        if (!response.ok) throw new Error("Location lookup failed");
        const reply = await response.json();
        if (!request.signal.aborted) setResult({ ...reply, query: lookupKey });
      } catch {
        if (!request.signal.aborted) setResult({
          query: lookupKey, suggestions: mode === "city" ? localCitySuggestions(query) : [], issue: "unavailable",
        });
      }
    }, 370);
    return () => { window.clearTimeout(timeout); request.abort(); };
  }, [lookup, lookupKey, query, mode, city, countryCode, exact]);

  function select(item: LocationSuggestion) {
    setOpen(false);
    setActive(-1);
    setExact(false);
    onSelect(item);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (items.length) {
        const next = event.key === "ArrowDown" ? (active + 1) % items.length : (active <= 0 ? items.length - 1 : active - 1);
        setActive(next);
        document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (event.key === "Enter" && lookup) {
      event.preventDefault();
      if (items[Math.max(0, active)]) select(items[Math.max(0, active)]);
    }
  }

  const message = !current ? "Finding locations…" : current.issue === "quota" ? "Location search has reached its limit. Try again later."
    : current.issue === "rate" ? "Too many searches. Wait a moment and try again."
    : current.issue === "unavailable" ? "Location search is unavailable." : !items.length ? "No matching locations found." : "";

  return <div className={styles.picker} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <input ref={input} id={id} name={name} aria-label={label} className={className} value={value} placeholder={placeholder}
      autoComplete="off" maxLength={mode === "city" ? 100 : 255} role="combobox" aria-autocomplete="list"
      aria-invalid={invalid || undefined} aria-describedby={describedBy}
      aria-expanded={lookup && items.length > 0} aria-controls={lookup && items.length ? listId : undefined}
      aria-activedescendant={lookup && items[active] ? `${listId}-${active}` : undefined}
      onChange={(event) => { setResult(null); setActive(-1); setOpen(true); setExact(false); onChange(event.target.value); }}
      onKeyDown={keyDown} />
    {lookup && <div className={styles.dropdown}>
      {message && <p className={styles.status} role="status">{message}</p>}
      {mode === "place" && query.length >= 6 && current && !current.issue && !items.length && !exact
        && <button type="button" className={styles.fallback} onClick={() => { input.current?.focus(); setExact(true); }}>Try full address search</button>}
      {items.length > 0 && <ul className={styles.options} id={listId} role="listbox" aria-label="Location suggestions">
        {items.map((item, index) => <li key={item.id} id={`${listId}-${index}`} role="option" aria-selected={active === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => select(item)}>
          <strong>{item.name}</strong><small>{item.address}</small>
        </li>)}
      </ul>}
      {items.some(({ source }) => source === "geoapify") && <LocationAttribution credit={items.find(({ credit }) => credit)?.credit} />}
    </div>}
  </div>;
}

export function CityFields({ initialCity, initialCountry, prefix, className, error }: {
  initialCity?: string | null; initialCountry?: string | null; prefix: string; className?: string; error?: string;
}) {
  const [city, setCity] = useState(initialCity ?? "");
  const [country, setCountry] = useState(initialCountry ?? "");
  const [receipt, setReceipt] = useState("");
  const [chosen, setChosen] = useState<LocationSuggestion | null>(null);
  const id = `${prefix}-city`;
  return <div className={styles.cityFields}>
    <label htmlFor={id}>City (optional)</label>
    <LocationPicker id={id} name="city" mode="city" value={city} placeholder="Search cities" invalid={Boolean(error)}
      describedBy={error ? `${id}-error` : undefined} className={className}
      onChange={(value) => { setCity(value); setCountry(""); setReceipt(""); setChosen(null); }}
      onSelect={(item) => { setCity(item.city); setCountry(item.country); setReceipt(item.receipt ?? ""); setChosen(item); }} />
    <input type="hidden" name="country" value={country} />
    <input type="hidden" name="cityReceipt" value={receipt} />
    {country && <small>{country}</small>}
    {chosen?.source === "geoapify" && <LocationAttribution credit={chosen.credit} />}
    {error && <p id={`${id}-error`} role="alert" className={styles.error}>{error}</p>}
  </div>;
}
