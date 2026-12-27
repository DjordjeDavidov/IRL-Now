"use client";

import { useState, useTransition } from "react";
import { Search, Star } from "lucide-react";
import { suggestNowInterest } from "@/actions/now-interests";
import { findCatalogMatches, type CatalogInterest } from "@/lib/now-mode";
import styles from "./now.module.css";

export function InterestPicker({ catalog, name, selected, onChange, onFavoritesChange, initial = [], favorites, suggestions = false, limit = 50 }: {
  catalog: CatalogInterest[];
  name?: string;
  selected?: string[];
  onChange?: (ids: string[]) => void;
  onFavoritesChange?: () => void;
  initial?: string[];
  favorites?: string[];
  suggestions?: boolean;
  limit?: number;
}) {
  const [chosen, setChosen] = useState(initial);
  const [starred, setStarred] = useState(favorites ?? []);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [shown, setShown] = useState(20);
  const [suggestion, setSuggestion] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, send] = useTransition();
  const choices = selected ?? chosen;
  const categories = [...new Set(catalog.flatMap((item) => item.categories))].sort();
  const matches = findCatalogMatches(category ? catalog.filter((item) => item.categories.includes(category)) : catalog, query);
  const canonical = new Map<string, CatalogInterest>();
  for (const item of catalog) {
    if (!canonical.has(item.key) || choices.includes(item.id)) canonical.set(item.key, item);
  }
  const results = [...new Set(matches.map((item) => item.key))].map((key) => canonical.get(key)!);
  function toggle(id: string) {
    const ids = choices.includes(id) ? choices.filter((value) => value !== id) : [...choices, id];
    setChosen(ids);
    setStarred((values) => values.filter((value) => ids.includes(value)));
    onChange?.(ids);
  }

  return <div className={styles.picker}>
    {name && choices.map((id) => <input key={id} type="hidden" name={name} value={id} />)}
    {favorites && <input type="hidden" name="favorite_fields" value="yes" />}
    {favorites && starred.map((id) => <input key={id} type="hidden" name="favorite_interest" value={id} />)}
    <div className={styles.filters}>
      <label><span><Search size={16} aria-hidden /> Find an interest</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setShown(20); }} /></label>
      {categories.length > 0 && <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value); setShown(20); }}>
        <option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>}
    </div>
    {choices.length > 0 && <ul className={styles.chips} aria-label="Selected interests">{catalog.filter((item) => choices.includes(item.id)).map((item) =>
      <li key={item.id}>{item.name}
        {favorites && <button type="button" aria-label={`Favorite ${item.name}`} aria-pressed={starred.includes(item.id)}
          disabled={starred.length === 12 && !starred.includes(item.id)} onClick={() => {
            setStarred((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]);
            onFavoritesChange?.();
          }}>
          <Star size={16} fill={starred.includes(item.id) ? "currentColor" : "none"} aria-hidden /></button>}
        <button type="button" aria-label={`Remove ${item.name}`} onClick={() => toggle(item.id)}>×</button>
      </li>)}</ul>}
    <p className={styles.muted}>{choices.length} selected{favorites ? " · Star up to 12 favorites" : ""}</p>
    <div className={styles.chips} role="group" aria-label="Available interests">{results.slice(0, shown).map((item) =>
      <button key={item.id} type="button" aria-pressed={choices.includes(item.id)}
        disabled={!choices.includes(item.id) && choices.length >= limit} onClick={() => toggle(item.id)}>{item.name}</button>)}</div>
    {results.length > shown && <button type="button" className={styles.textButton} onClick={() => setShown(shown + 20)}>Show more interests</button>}
    {!results.length && <p className={styles.muted}>No matching interests.</p>}
    {suggestions && <details><summary>Suggest an interest</summary>
      <div className={styles.suggest}>
        <label>Interest name<input value={suggestion} maxLength={80} onChange={(event) => setSuggestion(event.target.value)} /></label>
        <button type="button" className={styles.secondary} disabled={pending || suggestion.trim().length < 3} onClick={() => send(async () => {
          try {
            const message = await suggestNowInterest(suggestion);
            setFeedback(message);
            if (message === "Suggestion sent for review.") setSuggestion("");
          } catch {
            setFeedback("Could not submit your suggestion. Try again.");
          }
        })}>Send for review</button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
    </details>}
  </div>;
}
