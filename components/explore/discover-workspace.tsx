"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CalendarDays, List, Map as MapIcon, MapPin, Search, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { LocationPicker } from "@/components/location/location-picker";
import { discoveryCityFilter } from "@/lib/location";
import type { AiSearchResponse } from "@/lib/ai/services/ai-search";
import {
  cityById, discoverCities, discoverDayWindow, discoverHref, discoverTabs, discoverTimes, readCityFilter, readDiscoverFilters,
  type DiscoverCommunity, type DiscoverFilters, type DiscoverPerson, type DiscoverPlan, type DiscoverTab, type DiscoverTime,
} from "@/lib/discover";
import { DiscoverCommunityCard, DiscoverPersonCard, DiscoverPlanCard } from "./discover-cards";
import styles from "./discover.module.css";

const DiscoverMap = dynamic(() => import("./discover-map"), {
  ssr: false, loading: () => <p className={styles.empty} role="status">Loading map…</p>,
});

type Results = { plans: DiscoverPlan[]; people: DiscoverPerson[]; communities: DiscoverCommunity[]; hasMore: boolean };
const tabName: Record<DiscoverTab, string> = { all: "All", people: "People", events: "Plans", communities: "Communities" };

function filterAi(response: AiSearchResponse, filters: DiscoverFilters, zone: string): Results {
  const now = new Date();
  const window = filters.time ? discoverDayWindow(now, zone, filters.time) : null;
  const results: Results = { plans: [], people: [], communities: [], hasMore: false };
  const cityFilter = readCityFilter(filters.city);
  for (const row of response.results) {
    if (cityFilter && (!cityFilter.aliases.some((name) => name.toLowerCase() === row.city?.toLowerCase())
        || (cityFilter.country && cityFilter.country.toLowerCase() !== row.country?.toLowerCase()))) continue;
    if (row.type === "activity") {
      const start = new Date(row.startsAt);
      if (start <= now || (window && (start < window.start || start >= window.end))
          || (filters.category && filters.category !== row.categorySlug)) continue;
      results.plans.push({
        type: "plan", id: row.id, title: row.title, image: row.imageUrl, startsAt: row.startsAt,
        city: row.city, venue: row.venue, category: row.category, categorySlug: row.categorySlug, count: row.participantCount,
        capacity: row.capacity, full: row.full, participation: row.participation,
      });
    } else if (row.type === "user") {
      results.people.push({ type: "person", id: row.id, name: row.name, username: row.username, city: row.city,
        image: row.avatarUrl, interests: row.sharedInterests, match: row.matchScore });
    } else {
      results.communities.push({ type: "community", id: row.id, slug: row.slug, name: row.name, image: row.imageUrl, city: row.city,
        category: row.category, count: row.memberCount, description: row.description });
    }
  }
  return results;
}

export function DiscoverWorkspace({ filters: routeFilters, defaultCity, categories, results, canPin, viewerId, mapTtl, interests, canMoments, measurements }: {
  filters: DiscoverFilters; defaultCity?: string; categories: { slug: string; name: string }[];
  results: Results | null; canPin: boolean;
  viewerId: string; mapTtl: number;
  interests: import("@/lib/now-mode").CatalogInterest[];
  canMoments: boolean; measurements: Record<string, string>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = routeFilters.view === "map" && searchParams.get("view") === "map"
    ? readDiscoverFilters(new URLSearchParams(searchParams)) : routeFilters;
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<{ base: string; value: string } | null>(null);
  const [aiResponse, setAiResponse] = useState<AiSearchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cityDraft, setCityDraft] = useState<{ base: string; value: string } | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  const query = draft?.base === filters.q ? draft.value : aiResponse?.query ?? filters.q;
  const map = filters.view === "map";
  const city = cityById(filters.city || (map ? defaultCity : "")) ?? discoverCities[0];
  const listOnlyCity = filters.city && !cityById(filters.city);
  const cityLabel = cityDraft?.base === filters.city ? cityDraft.value : readCityFilter(filters.city)?.name ?? (map ? city.name : "");
  const zone = city.zone;
  const listed = aiResponse ? filterAi(aiResponse, filters, zone) : results;
  const aiPlans = aiResponse ? aiResponse.results.filter((result) => result.type === "activity").map((result) => result.id) : undefined;

  function go(change: Partial<DiscoverFilters>) {
    const next = { ...filters, page: 1, ...change };
    const href = discoverHref(next);
    if (map && next.view === "map") window.history.pushState(null, "", href);
    else startTransition(() => router.push(href, { scroll: false }));
  }

  function keyword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    request.current?.abort();
    setBusy(false);
    setError("");
    setAiResponse(null);
    go({ q: query.trim() });
  }

  async function askAi() {
    if (busy) return;
    const value = query.trim();
    if (value.length < 6) {
      setError("Enter at least six characters to ask AI Search.");
      return;
    }
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ai-search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: value, requestId: crypto.randomUUID() }), signal: controller.signal,
      });
      const data = await response.json() as AiSearchResponse & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "AI Search is unavailable right now.");
      if (controller.signal.aborted) return;
      setAiResponse(data);
      setDraft(null);
    } catch (failure) {
      if (!controller.signal.aborted) setError(`${failure instanceof Error ? failure.message : "AI Search is unavailable right now."} You can still search by keyword.`);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function clearAi() {
    setAiResponse(null);
    setDraft(null);
    setError("");
  }

  const back = discoverHref(filters);
  const showPlans = filters.tab === "all" || filters.tab === "events";
  const showPeople = filters.tab === "all" || filters.tab === "people";
  const showCommunities = filters.tab === "all" || filters.tab === "communities";
  const hasResults = listed && ((showPlans && listed.plans.length) || (showPeople && listed.people.length) || (showCommunities && listed.communities.length));

  return <div className={styles.workspace}>
    <h1 className="sr-only">Discover</h1>
    <form className={styles.search} role="search" onSubmit={keyword}>
      <button className={styles.icon} type="submit" aria-label="Search by keyword" title="Search by keyword"><Search aria-hidden="true" /></button>
      <input aria-label="Search people, plans and communities" type="search" placeholder="Find something to do" list="discover-interests"
        value={query} maxLength={500} onChange={(event) => setDraft({ base: filters.q, value: event.target.value })} />
      <button className={styles.ai} type="button" aria-label="Run AI Search" aria-pressed={Boolean(aiResponse)} title="Run AI Search"
        disabled={busy} onClick={askAi}><Sparkles aria-hidden="true" /></button>
    </form>
    <datalist id="discover-interests">{interests.map((item) => <option key={item.id} value={item.name}>{item.aliases.join(", ")}</option>)}</datalist>
    {busy && <p className={styles.message} role="status">Searching with AI…</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {aiResponse && <p className={styles.message} role="status">AI results <button type="button" className={styles.textLink} onClick={clearAi}>Clear AI results</button></p>}

    <div className={styles.toolbar}>
      <div className={styles.segment} aria-label="Discover view" role="group">
        <button type="button" aria-pressed={!map} onClick={() => go({ view: "list" })}><List aria-hidden="true" />List</button>
        <button type="button" aria-pressed={map} disabled={Boolean(listOnlyCity)} onClick={() => go({ view: "map" })}><MapIcon aria-hidden="true" />Map</button>
      </div>
      <div className={styles.cityPicker}><MapPin aria-hidden="true" />
        <LocationPicker mode="city" label="Discover city" value={cityLabel} className={styles.cityInput} placeholder="All locations"
          onChange={(value) => setCityDraft({ base: filters.city, value })}
          onSelect={(item) => {
            const next = discoveryCityFilter(item.city, item.country, item.countryCode);
            setCityDraft(null);
            go({ city: next, view: next.startsWith("place:") ? "list" : filters.view });
          }} />
        {(filters.city || cityDraft?.value) && <button type="button" className={styles.icon} aria-label="Clear city filter" onClick={() => {
          setCityDraft(null);
          go({ city: "" });
        }}>×</button>}
      </div>
    </div>
    {listOnlyCity && <p className={styles.message}>The map covers Belgrade, Novi Sad and Niš. Plans in this city are available in List.</p>}

    {!map && <div className={styles.chips} aria-label="Result type" role="group">
      {discoverTabs.map((tab) => <button type="button" className={styles.chip} key={tab} aria-pressed={filters.tab === tab}
        onClick={() => go({ tab })}>{tabName[tab]}</button>)}
    </div>}

    {canMoments && (map ? <div className={styles.chips} role="group" aria-label="Map activity layer">
      <button type="button" className={styles.chip} aria-pressed={filters.layer !== "moments"} onClick={() => go({ layer: undefined })}>Plans & business events</button>
      <button type="button" className={styles.chip} aria-pressed={filters.layer === "moments"} onClick={() => go({ layer: "moments" })}>Moments</button>
    </div> : <Link href={`/moments?city=${city.id}`} className={styles.textLink}>Browse Moments</Link>)}
    {(map || showPlans) && <div className={styles.filters}>
      <div className={styles.chips} aria-label="Activity category" role="group">
        <button className={styles.chip} type="button" aria-pressed={!filters.category} onClick={() => go({ category: "" })}>All categories</button>
        {categories.map(({ name, slug }) => <button type="button" key={slug} className={styles.chip}
          aria-pressed={filters.category === slug} onClick={() => go({ category: slug })}>{name}</button>)}
      </div>
      {(!map || filters.layer !== "moments") && <label className={styles.select}><CalendarDays aria-hidden="true" /><span className="sr-only">Plan dates</span>
        <select value={filters.time || (map ? "two" : "")} onChange={(event) => go({ time: event.target.value as DiscoverTime | "" })}>
          {!map && <option value="">Any upcoming date</option>}
          {discoverTimes.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>}
    </div>}

    {pending && <p className={styles.message} role="status">Updating Discover…</p>}
    {map ? <DiscoverMap key={`${viewerId}:${city.id}`} city={city} filters={filters} aiPlans={aiPlans} back={back}
      canPin={filters.layer === "moments" ? canMoments : canPin} viewerId={viewerId} ttl={mapTtl} /> : (
      <div className={styles.results} aria-busy={pending}>
        {!hasResults && <p className={styles.empty}>No results match this search and its filters.</p>}
        {showPlans && Boolean(listed?.plans.length) && <section aria-labelledby="discover-plans">
          <h2 id="discover-plans">Plans</h2>
          <div className={styles.planGrid}>{listed?.plans.map((plan) => <DiscoverPlanCard key={plan.id} plan={plan} zone={zone} back={back} ticket={measurements[plan.id]} />)}</div>
        </section>}
        {showPeople && Boolean(listed?.people.length) && <section aria-labelledby="discover-people">
          <h2 id="discover-people">People</h2>
          <div className={styles.rows}>{listed?.people.map((person) => <DiscoverPersonCard key={person.id} person={person} />)}</div>
        </section>}
        {showCommunities && Boolean(listed?.communities.length) && <section aria-labelledby="discover-communities">
          <h2 id="discover-communities">Communities</h2>
          <div className={styles.rows}>{listed?.communities.map((community) => <DiscoverCommunityCard key={community.id} community={community} />)}</div>
        </section>}
        {!aiResponse && listed?.hasMore && filters.tab !== "all" && <Link className={styles.chip}
          href={discoverHref({ ...filters, page: filters.page + 1 })} scroll={false}>Show more <ArrowRight aria-hidden="true" /></Link>}
      </div>
    )}
  </div>;
}
