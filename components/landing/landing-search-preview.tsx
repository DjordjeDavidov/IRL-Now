"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Camera, CircleDot, Clapperboard, Coffee, Flag, Gamepad2, MapPin, Mic, Mountain, Music2, Search, Sparkles, Users, Utensils } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { exampleSearch, searchExamples, type PreviewResult } from "./preview-data";
import styles from "./landing-extension.module.css";

const suggestionIcons = [Clapperboard, Mountain, CircleDot];
const interestIcons: Record<string, typeof Gamepad2> = {
  Gaming: Gamepad2, Karting: Flag, Sushi: Utensils, Karaoke: Mic, Food: Utensils,
  Hiking: Mountain, Photography: Camera, "Horror movies": Clapperboard, Coffee, Tennis: CircleDot, "Live music": Music2,
};

function SearchResultCard({ result }: { result: PreviewResult }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const { kind, title, image, match, summary, interests, secondary, detail } = result;
  const MetaIcon = kind === "Plan" ? CalendarDays : Users;
  return (
    <article className={styles.searchCard}>
      <div className={`${styles.searchPhoto} ${kind === "Person" ? styles.searchPortrait : ""}`}>
        <Image src={image} alt="" fill sizes="(min-width: 72rem) 400px, (min-width: 38rem) 34vw, 120px" />
        <span className={styles.photoTag}>{kind} · Example</span>
      </div>
      <div className={styles.searchCardBody}>
        <div className={styles.searchCardHeading}>
          <h3>{title}</h3>
          {match && <span className={styles.match}>{match}% interest match</span>}
        </div>
        <p className={styles.meta}>{kind !== "Person" && <MetaIcon aria-hidden="true" />}{summary}</p>
        {secondary && <p className={styles.meta}><MapPin aria-hidden="true" />{secondary}</p>}
        {interests && <ul className={styles.interests}>{interests.map(interest => {
          const Icon = interestIcons[interest];
          return <li key={interest}>{Icon && <Icon aria-hidden="true" />}{interest}</li>;
        })}</ul>}
        <button type="button" className={`${styles.iconAction} ${styles.resultAction}`} aria-expanded={open} aria-controls={detailId} aria-label={`${open ? "Close" : "Preview"} ${title}`} onClick={() => setOpen(!open)}>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <p id={detailId} className={styles.resultDetail} hidden={!open}>{detail}</p>
    </article>
  );
}

export function LandingSearchPreview() {
  const [query, setQuery] = useState(exampleSearch);
  const [submittedQuery, setSubmittedQuery] = useState(exampleSearch);
  const inputId = useId();
  const exact = searchExamples.find(example => example.query.toLowerCase() === submittedQuery.toLowerCase());
  const example = exact ?? searchExamples.find(example => example.terms.test(submittedQuery));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(query.trim());
  }

  return (
    <>
      <form className={styles.exampleSearch} role="search" aria-label="Try an example AI search" onSubmit={submit}>
        <label htmlFor={inputId} className={styles.exampleLabel}>Example search</label>
        <div className={styles.searchField}>
          <Search aria-hidden="true" />
          <input id={inputId} type="search" autoComplete="off" maxLength={120} value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder={exampleSearch} />
          <button type="submit" aria-label="Run example search"><Sparkles aria-hidden="true" /></button>
        </div>
      </form>
      <div className={styles.suggestions} role="group" aria-label="Suggested example searches">
        {searchExamples.slice(0, 3).map(({ query }, index) => {
          const Icon = suggestionIcons[index];
          return <button className={styles.chip} type="button" key={query} aria-pressed={exact?.query === query} onClick={() => { setQuery(query); setSubmittedQuery(query); }}><Icon aria-hidden="true" />{query}</button>;
        })}
      </div>
      <p className={styles.visuallyHidden} role="status">{example ? `Three fictional results for ${submittedQuery}` : "No example matches this search."}</p>
      {example ? <div className={`${styles.tileGrid} ${styles.searchResults}`} key={submittedQuery}>
        {example.results.map(result => <SearchResultCard key={result.kind} result={result} />)}
      </div> : <div className={styles.empty}><p>No example matches this search. Try one of the suggestions or return to the sushi and karaoke example.</p>
        <button type="button" className={styles.actionLink} onClick={() => { setQuery(exampleSearch); setSubmittedQuery(exampleSearch); }}>Show original example</button>
      </div>}
      <div className={styles.discover}><Link className={styles.actionLink} href="/explore" prefetch={false}>Explore Discover <ArrowRight aria-hidden="true" /></Link></div>
    </>
  );
}
