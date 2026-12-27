"use client";

import Link from "next/link";
import { X, Zap } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { getNowAvailabilityCatalog } from "@/actions/now-mode";
import type { CatalogInterest } from "@/lib/now-mode";
import type { readNowAvailability } from "@/server/now-view";
import { NowAvailabilityForm, useAvailabilityTime } from "./now-availability-form";
import styles from "./now.module.css";

export function HomeAvailability({ data, profileCity }: {
  data: Awaited<ReturnType<typeof readNowAvailability>>;
  profileCity: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [catalog, setCatalog] = useState<CatalogInterest[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, startTransition] = useTransition();
  const { active, availability, ready } = data;
  const remaining = useAvailabilityTime(active && availability ? availability.expires_at.getTime() : null);

  function loadCatalog() {
    if (catalog || loading) return;
    setError(false);
    startTransition(async () => {
      try {
        const items = await getNowAvailabilityCatalog();
        if (items) setCatalog(items);
        else setError(true);
      } catch {
        setError(true);
      }
    });
  }

  return <>
    <button type="button" className={styles.homeTrigger} aria-haspopup="dialog" data-available={active}
      onClick={() => {
        dialog.current?.showModal();
        if (ready) loadCatalog();
      }}>
      <Zap size={16} aria-hidden />
      {active ? <span>{remaining === null ? "Available" : `Available · ${remaining} min`}</span> : <span>IRL Now</span>}
    </button>
    <dialog ref={dialog} className={styles.homeDialog} aria-labelledby={title}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className={styles.homeDialogBody}>
        <header className={styles.homeDialogHeader}>
          <h2 id={title}>{active ? "You're available" : "Set availability"}</h2>
          <form method="dialog"><button type="submit" className={styles.dialogClose} aria-label="Close availability"><X size={20} aria-hidden /></button></form>
        </header>
        {!ready ? <p role="status" className={styles.muted}>Availability is temporarily unavailable. You can still browse upcoming plans.</p>
          : catalog ? <NowAvailabilityForm active={active} availability={availability} catalog={catalog} profileCity={profileCity} />
            : error ? <div className={styles.actions}><p role="alert" className={styles.error}>Availability options failed to load.</p>
              <button type="button" className={styles.secondary} onClick={loadCatalog}>Retry</button></div>
              : <p role="status" className={styles.muted}>Loading availability options…</p>}
        <Link href="/now" className={styles.textButton} onClick={() => dialog.current?.close()}>Browse plans and Smart Invites</Link>
      </div>
    </dialog>
  </>;
}
