"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { respondToNowGroup } from "@/actions/now-mode";
import { areaName, cityName } from "@/lib/now-mode";
import type { loadNowPage, pendingNowInvites } from "@/server/now-view";
import { defaultAvailabilityCity, NowAvailabilityForm } from "./now-availability-form";
import { NowControls } from "./now-controls";
import styles from "./now.module.css";

type PageData = Awaited<ReturnType<typeof loadNowPage>>;
type Group = PageData["accepted"][number]["group"];
const dateTime = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade" });

function GroupCard({ group, invited, expires }: { group: Group; invited?: boolean; expires?: Date }) {
  const count = group._count.members;
  return <article className={styles.card}>
    <p className={styles.eyebrow}><Zap size={15} aria-hidden /> Smart Invite</p>
    <h3>{group.interest.name}</h3>
    <p className={styles.muted}>{group.mode === "ONLINE" ? "Online" : [areaName(group.city, group.area), cityName(group.city)].filter(Boolean).join(" · ")}</p>
    <p className={styles.muted}>{dateTime.format(group.starts_at)} · {count}/{group.capacity} accepted
      {group.status === "RECRUITING" ? group.capacity === count ? " · Full" : ` · ${group.capacity - count} open` : group.status === "STARTED" ? " · Started" : " · Recruitment closed"}</p>
    {expires && <p className={styles.muted}>Respond by {dateTime.format(expires)}</p>}
    {!invited && !group.chat_opened_at && <p className={styles.muted}>Chat opens when another person accepts.</p>}
    {!invited && group.chat_opened_at && <Link className={styles.primary} href={`/chats/smart/${group.id}`}>Open group chat</Link>}
    <NowControls action={respondToNowGroup} group={group.id} controls={invited
      ? [{ operation: "accept", label: "Accept", primary: true }, { operation: "skip", label: "Skip" }]
      : [{ operation: "leave", label: "Leave group", confirm: "Leave this group? You can still match with another group while available." }]} />
  </article>;
}

export function NowInvitations({ invitations }: { invitations: Awaited<ReturnType<typeof pendingNowInvites>> }) {
  if (!invitations.length) return null;
  return <section className={styles.panel} aria-label="Smart Invitations">
    <h2>Smart Invitations</h2>
    <div className={styles.choices}>{invitations.map(({ group, offered_until }) => <GroupCard key={group.id} group={group} invited expires={offered_until} />)}</div>
  </section>;
}

export function NowWorkspace({ data, profileCity, weather }: { data: PageData; profileCity: string | null; weather: boolean }) {
  const router = useRouter();
  const [city, setCity] = useState(() => defaultAvailabilityCity(data.availability, profileCity));
  const [checking, setChecking] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  useEffect(() => {
    if (!data.active) return;
    let inFlight = false;
    async function update() {
      if (document.visibilityState !== "visible" || inFlight) return;
      inFlight = true;
      try {
        await fetch("/api/now/reconcile", { method: "POST", signal: AbortSignal.timeout(12000) });
      } catch { /* A future refresh will retry. */ }
      finally {
        router.refresh();
        inFlight = false;
      }
    }
    const interval = window.setInterval(update, 20000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", update); };
  }, [data.active, router]);

  return <div className={styles.page}>
    <header className={styles.intro}>
      <p className={styles.eyebrow}><Zap size={18} aria-hidden /> IRL Now Mode</p>
      <h1>What are you up for?</h1>
      <p>Go available to find people ready for the same thing, or explore plans happening soon.</p>
      <div className={styles.actions}>
        <Link className={styles.secondary} href={`/explore?view=list&city=${city}`}>Discover List</Link>
        <Link className={styles.secondary} href={`/explore?view=map&city=${city}`}><MapPin size={16} aria-hidden /> Discover Map</Link>
      </div>
    </header>
    {!data.ready && <p role="status" className={styles.panel}>Availability and Smart Invites are temporarily unavailable. You can still browse upcoming plans.</p>}
    <div className={styles.grid}>
      {data.ready && <section className={styles.panel}>
        <h2>{data.active ? "You're available" : "Set availability"}</h2>
        <NowAvailabilityForm active={data.active} availability={data.availability} catalog={data.catalog}
          profileCity={profileCity} onCityChange={setCity} />
      </section>}
      <div className={styles.page}>
        {data.ready && <section className={styles.panel}>
          <h2>Smart Invites</h2>
          {data.invites.length === 0 && <p className={styles.muted}>{!data.active ? "Go available to receive offers for small groups."
            : data.canMatch ? "Looking for people whose interests and availability overlap yours. You can keep browsing."
              : "Choose a specific interest in your availability preferences to receive Smart Invites."}</p>}
          {data.active && <div className={styles.actions}><button type="button" className={styles.secondary} disabled={checking} onClick={async () => {
            setChecking(true);
            setRefreshError("");
            try {
              const response = await fetch("/api/now/reconcile", { method: "POST", signal: AbortSignal.timeout(12000) });
              if (!response.ok) setRefreshError("Could not check for matches. Try again.");
              router.refresh();
            } catch { setRefreshError("Could not check for matches. Try again."); }
            finally { setChecking(false); }
          }}>{checking ? "Checking…" : "Check for matches"}</button>{refreshError && <p className={styles.error} role="alert">{refreshError}</p>}</div>}
          {data.invites.length > 0 && <div className={styles.choices}>{data.invites.map(({ group, offered_until }) => <GroupCard key={group.id} group={group} invited expires={offered_until} />)}</div>}
        </section>}
        {data.accepted.length > 0 && <section className={styles.panel}><h2>Your groups</h2><div className={styles.choices}>{data.accepted.map(({ group }) => <GroupCard key={group.id} group={group} />)}</div></section>}
        <section className={styles.panel}>
          <h2>Suggested for you</h2>
          {data.suggested.length === 0 ? <p className={styles.muted}>No eligible plans in this window. Try Discover for later dates or other cities.</p>
            : <div className={styles.choices}>{data.suggested.map((item) => <article className={styles.card} key={item.href}>
              <p className={styles.eyebrow}>{item.type}</p><h3><Link href={item.href}>{item.title}</Link></h3>
              <p className={styles.muted}>{dateTime.format(item.at)}{item.full ? " · Full" : ""}</p>{item.detail && <p className={styles.muted}>{item.detail}</p>}
            </article>)}</div>}
        </section>
        <section className={styles.panel}>
          <h2>Happening soon</h2>
          {data.soon.length ? <ol>{data.soon.map((item) => <li key={item.href}><Link className={styles.textButton} href={item.href}>{item.title}</Link><span className={styles.muted}>{dateTime.format(item.at)}</span></li>)}</ol>
            : <p className={styles.muted}>There are no upcoming plans in this time window.</p>}
        </section>
      </div>
    </div>
    {weather && <p className={styles.muted}>City forecasts from <a className={styles.textButton} href="https://open-meteo.com/">Open-Meteo</a></p>}
  </div>;
}
