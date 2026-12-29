"use client";

import { useEffect, useRef, useState } from "react";
import { discoverDayWindow, groupMapVenues, mapItemExpiry, type DiscoverCity, type DiscoverTime, type MapVenue, type Viewport } from "@/lib/discover";
import {
  mapBoundsParam, mapCachedPlans, mapCoverage, mapRevisionCookie, type MapArea, type MapAreaEntry, type MapPlanResponse,
} from "@/lib/discover-map-cache";

const maxScopes = 6;
const maxAreas = 12;
const concurrent = 4;
const retryDelay = 5000;
const emptyVenues: MapVenue[] = [];

type Bucket = {
  controller: AbortController;
  entries: Map<string, MapAreaEntry>;
  pending: Map<string, Promise<void>>;
  retryAt: number;
  denied: boolean;
};

let session: { identity: string; buckets: Map<string, Bucket>; denied: boolean } | undefined;

function abandon(buckets: Map<string, Bucket>) {
  for (const bucket of buckets.values()) bucket.controller.abort();
  buckets.clear();
}

function bucketFor(identity: string, key: string) {
  if (session?.identity !== identity) {
    if (session) abandon(session.buckets);
    session = { identity, buckets: new Map(), denied: false };
  }
  const buckets = session.buckets;
  const existing = buckets.get(key);
  if (existing) {
    buckets.delete(key);
    buckets.set(key, existing);
    return existing;
  }
  if (buckets.size >= maxScopes) {
    const oldest = buckets.keys().next().value!;
    buckets.get(oldest)?.controller.abort();
    buckets.delete(oldest);
  }
  const bucket: Bucket = { controller: new AbortController(), entries: new Map(), pending: new Map(), retryAt: 0, denied: session.denied };
  buckets.set(key, bucket);
  return bucket;
}

function revision() {
  return typeof document === "undefined" ? "" : document.cookie.split("; ").find((part) =>
    part.startsWith(mapRevisionCookie + "="))?.slice(mapRevisionCookie.length + 1) ?? "";
}

function loadArea(bucket: Bucket, area: MapArea, query: string, viewerId: string, expectedRevision: string) {
  const existing = bucket.pending.get(area.id);
  if (existing) return existing;
  const fetchedAt = Date.now();
  const params = new URLSearchParams(query);
  params.set("bounds", mapBoundsParam(area.bounds));

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = window.setTimeout(cancel, 9000);
  bucket.controller.signal.addEventListener("abort", cancel, { once: true });

  const request = Promise.resolve().then(async () => {
    try {
      const { signal } = controller;
      const res = await fetch(`/api/discover/map?${params}`, { signal, cache: "no-store" });
      if (signal.aborted || revision() !== expectedRevision) return;
      if (res.status === 401 || res.status === 403 || (res.ok && res.headers.get("X-IRL-Map-Viewer") !== viewerId)) {
        bucket.denied = true;
        if (session) {
          session.denied = true;
          abandon(session.buckets);
        }
        return;
      }
      if (!res.ok) throw new Error("Map plans unavailable");
      const data: MapPlanResponse = await res.json();
      if (signal.aborted || revision() !== expectedRevision) return;
      bucket.entries.delete(area.id);
      if (bucket.entries.size >= maxAreas) {
        const oldestArea = [...bucket.entries.keys()].find((id) => id !== "city");
        if (oldestArea) bucket.entries.delete(oldestArea);
      }
      bucket.entries.set(area.id, { ...area, data, fetchedAt });
    } catch {
      if (!bucket.controller.signal.aborted) bucket.retryAt = Date.now() + retryDelay;
    } finally {
      window.clearTimeout(timeout);
      bucket.controller.signal.removeEventListener("abort", cancel);
      bucket.pending.delete(area.id);
    }
  });
  bucket.pending.set(area.id, request);
  return request;
}

type MapState = {
  venues: MapVenue[]; ready: boolean; limited: boolean; unavailable: boolean; error: string | null; denied: boolean;
};
const emptyState: MapState = { venues: emptyVenues, ready: false, limited: false, unavailable: false, error: null, denied: false };

export function useMapPlans({ viewerId, city, viewport, enabled, query, time, ttl, retry }: {
  viewerId: string; city: DiscoverCity; viewport: Viewport | null; enabled: boolean;
  query: string; time: DiscoverTime; ttl: number; retry: number;
}) {
  const [browserRevision, setBrowserRevision] = useState(revision);
  const [restore, setRestore] = useState(0);
  const [wake, setWake] = useState(0);
  const [result, setResult] = useState<{ key: string; state: MapState; signature: string } | null>(null);
  const lastRetry = useRef(0);
  const identity = JSON.stringify([viewerId, browserRevision, restore]);
  const key = JSON.stringify([identity, query]);

  useEffect(() => {
    // A fresh mount from the authenticated route can succeed after an earlier
    // session rejection. Discard the denied cache before requesting again.
    if (session?.identity === identity && session.denied) session = undefined;
  }, [identity]);

  useEffect(() => {
    const check = () => setBrowserRevision(revision());
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) setRestore((previous) => previous + 1);
      check();
    };
    const resume = () => {
      check();
      if (!document.hidden) setWake((previous) => previous + 1);
    };
    const cookieStore = window.cookieStore;
    cookieStore?.addEventListener("change", check);
    const timer = cookieStore ? undefined : window.setInterval(check, 1000);
    window.addEventListener("pageshow", restorePage);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      cookieStore?.removeEventListener("change", check);
      window.clearInterval(timer);
      window.removeEventListener("pageshow", restorePage);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !viewport) return;
    const bounds = viewport;
    let stopped = false;
    let timer: number | undefined;

    function update() {
      if (stopped || revision() !== browserRevision) return;
      window.clearTimeout(timer);
      const now = Date.now();
      const todayEnds = discoverDayWindow(new Date(now), city.zone, "today").end.getTime();
      const bucket = bucketFor(identity, JSON.stringify([query, todayEnds]));
      if (retry !== lastRetry.current) {
        lastRetry.current = retry;
        bucket.retryAt = 0;
      }
      const coverage = mapCoverage(city.bounds, bounds, bucket.entries, now, ttl);
      const windowEnd = discoverDayWindow(new Date(now), city.zone, time).end.getTime();
      const plans = bucket.denied ? [] : mapCachedPlans(bucket.entries.values(), now, ttl)
        .filter((plan) => plan.type === "moment" || Date.parse(plan.startsAt) < windowEnd);
      const venues = plans.length ? groupMapVenues(plans) : emptyVenues;
      const state = {
        venues, ready: coverage.covered, limited: coverage.limited,
        unavailable: bucket.entries.get("city")?.data.unavailable === true,
        error: bucket.retryAt > now ? "Couldn’t refresh this map area." : null, denied: bucket.denied,
      };
      publish(state);
      if (bucket.denied) return;
      const refreshLead = Math.min(5000, ttl / 5);
      const deadlines = [todayEnds, now + ttl];
      if (bucket.retryAt > now) deadlines.push(bucket.retryAt);
      for (const entry of bucket.entries.values()) {
        deadlines.push(entry.fetchedAt + ttl, entry.fetchedAt + ttl - refreshLead);
      }
      for (const plan of plans) deadlines.push(mapItemExpiry(plan));
      const next = Math.min(...deadlines.filter((deadline) => deadline > now));
      timer = window.setTimeout(update, Math.max(25, next - now));

      const freeSlots = Math.max(0, concurrent - bucket.pending.size);
      if (bucket.retryAt <= now) {
        const missing = coverage.requested.filter((area) => !bucket.pending.has(area.id));
        for (const area of missing.slice(0, freeSlots)) loadArea(bucket, area, query, viewerId, browserRevision);
      }
      if (bucket.pending.size) {
        // A pan shares the outstanding requests. Render only against the latest viewport and filter scope.
        void Promise.race(bucket.pending.values()).then(() => {
          if (bucket.denied && !stopped) publish({ ...emptyState, denied: true });
          else update();
        });
      }
    }

    function publish(state: MapState) {
      const signature = JSON.stringify(state);
      setResult((current) => {
        if (current?.key === key && current.signature === signature) return current;
        const sameVenues = current?.key === key && JSON.stringify(current.state.venues) === JSON.stringify(state.venues);
        return { key, signature, state: sameVenues ? { ...state, venues: current.state.venues } : state };
      });
    }

    timer = window.setTimeout(update, 220);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [viewerId, city, viewport, enabled, query, time, ttl, retry, identity, key, browserRevision, wake]);

  if (!enabled || result?.key !== key) return emptyState;
  return result.state;
}
