"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import buttons from "@/components/plans/plans.module.css";
import type { MeasurementEvent } from "@/server/business-analytics";
import styles from "./commerce.module.css";

type Event = { ticket: string; kind: MeasurementEvent };
let queued: Event[] = [];
let flushHandle: ReturnType<typeof setTimeout> | null = null;

async function send(data: object) {
  const response = await fetch("/api/monetization/measure", { method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  if (!response.ok) throw new Error("Measurement unavailable");
  return response.json() as Promise<{ ok: boolean; challenge?: string }>;
}

function queue(ticket: string, kind: MeasurementEvent, immediate = false) {
  queued.push({ ticket, kind });
  function flush() {
    if (flushHandle) clearTimeout(flushHandle);
    flushHandle = null;
    const events = queued.splice(0, 12);
    if (events.length) void send({ action: "analytics", events }).catch(() => {});
    if (queued.length) flushHandle = setTimeout(flush, 250);
  }
  if (immediate || queued.length >= 12) flush();
  else if (!flushHandle) flushHandle = setTimeout(flush, 300);
}

function monitor(target: Element, start: () => () => void) {
  let intersects = false;
  let cancel: (() => void) | undefined;
  function update() {
    if (!intersects || document.visibilityState !== "visible") {
      cancel?.();
      cancel = undefined;
    } else if (!cancel) cancel = start();
  }
  const observer = new IntersectionObserver(([entry]) => {
    intersects = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.5);
    update();
  }, { threshold: [0, 0.5] });
  observer.observe(target);
  document.addEventListener("visibilitychange", update);
  return () => { observer.disconnect(); cancel?.(); document.removeEventListener("visibilitychange", update); };
}

export function OrganicMeasurement({ ticket, kind, className, children }: {
  ticket: string | null; kind: MeasurementEvent; className?: string; children: ReactNode;
}) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ticket || !node.current || !("IntersectionObserver" in window)) return;
    let counted = false;
    return monitor(node.current, () => {
      const timer = setTimeout(() => {
        if (!counted && document.visibilityState === "visible") { counted = true; queue(ticket, kind); }
      }, 1100);
      return () => clearTimeout(timer);
    });
  }, [ticket, kind]);
  return <div ref={node} className={className}>{children}</div>;
}

export function MeasuredLink({ ticket, kind, children, ...props }: ComponentProps<"a"> & {
  ticket: string | null; kind: MeasurementEvent;
}) {
  return <a {...props} onClick={() => { if (ticket) queue(ticket, kind, true); }}>{children}</a>;
}

export function SponsoredCard({ offer }: { offer: { ticket: string; business: string; title: string; image: string | null; href: string } }) {
  const ref = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!ref.current || hidden || !("IntersectionObserver" in window)) return;
    let sent = false;
    return monitor(ref.current, () => {
      let valid = true;
      let timer: number | undefined;
      if (!sent) void send({ action: "begin", ticket: offer.ticket }).then(({ challenge }) => {
        if (!valid || !challenge) return;
        timer = window.setTimeout(() => {
          if (!valid || sent || document.visibilityState !== "visible") return;
          sent = true;
          void send({ action: "qualify", ticket: challenge }).catch(() => {});
        }, 1150);
      }).catch(() => {});
      return () => { valid = false; window.clearTimeout(timer); };
    });
  }, [offer.ticket, hidden]);
  async function hide(report: boolean) {
    setPending(true); setError(false);
    try {
      const response = await send({ action: report ? "report" : "hide", ticket: offer.ticket });
      if (!response.ok) throw new Error();
      setHidden(true);
    } catch { setError(true); }
    finally { setPending(false); }
  }
  if (hidden) return <p className={styles.status} role="status">Promotion hidden.</p>;
  return <article className={`${styles.panel} ${styles.offer}`} ref={ref} aria-label="Sponsored sandbox promotion">
    <div className={styles.actions}><span className={styles.sponsored}>Sponsored</span><span className={styles.muted}>Sandbox · {offer.business}</span></div>
    {offer.image && (
      // eslint-disable-next-line @next/next/no-img-element -- Images reuse the existing business photo URLs.
      <img src={offer.image} alt="" loading="lazy" />
    )}
    <h2>{offer.title}</h2>
    <div className={styles.actions}>
      <Link href={offer.href} className={buttons.secondary} onClick={() => { void send({ action: "promo-click", ticket: offer.ticket }).catch(() => {}); }}>View details</Link>
      <button type="button" disabled={pending} className={buttons.textButton} onClick={() => hide(false)}>Hide</button>
      <button type="button" disabled={pending} className={buttons.textButton} onClick={() => hide(true)}>Report promotion</button>
    </div>
    {error && <p role="alert" className={styles.error}>Could not save your feedback. Try again.</p>}
  </article>;
}
