import Link from "next/link";
import { Building2, CalendarDays, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { PlanCover } from "@/components/plans/plan-media";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import brand from "@/components/landing/landing.module.css";
import { businessEventHref } from "@/lib/business";
import { formatDiscoverDate } from "@/lib/discover";
import { MeasuredLink, OrganicMeasurement } from "@/components/monetization/measurement";
import { locationLinks } from "@/lib/location";
import type { getCurrentUser } from "@/server/auth";
import type { findPublicBusinessEvent } from "@/server/business";

type BusinessEvent = NonNullable<Awaited<ReturnType<typeof findPublicBusinessEvent>>>;

export function BusinessPublicShell({ viewer, children }: {
  viewer: Awaited<ReturnType<typeof getCurrentUser>>; children: ReactNode;
}) {
  if (viewer) return <BusinessManagementShell viewer={{ ...viewer, profile: viewer.profiles }}><div className={styles.page}>{children}</div></BusinessManagementShell>;
  return <div className={`${brand.surface} ${styles.publicShell}`}>
    <header className={styles.page}><Link href="/" className={brand.wordmark}><span className="sr-only">IRL Now home</span></Link></header>
    <main className={styles.page}>{children}</main>
  </div>;
}

export function BusinessDirections({ business, ticket = null }: {
  business: { address: string; latitude: number; longitude: number }; ticket?: string | null;
}) {
  const links = locationLinks(business.address, business);
  return <div className={styles.actions} aria-label="Directions">
    <MeasuredLink className={buttons.secondary} ticket={ticket} kind="directions" href={links.google} target="_blank" rel="noreferrer">Google Maps</MeasuredLink>
    <MeasuredLink className={buttons.secondary} ticket={ticket} kind="directions" href={links.apple} target="_blank" rel="noreferrer">Apple Maps</MeasuredLink>
    <MeasuredLink className={buttons.secondary} ticket={ticket} kind="directions" href={links.waze} target="_blank" rel="noreferrer">Waze</MeasuredLink>
  </div>;
}

export function BusinessEventSummary({ event, mode = "row", ticket = null }: { event: BusinessEvent; mode?: "row" | "detail"; ticket?: string | null }) {
  const href = businessEventHref(event.business.id, event.id);
  const card = <article className={mode === "detail" ? styles.panel : styles.row}>
    {mode === "detail" && <PlanCover category={event.category.slug} url={event.image_url || event.business.cover_url} className={styles.cover} />}
    <div className={styles.stack}>
      <p className={styles.meta}><Building2 className="inline" size={16} aria-hidden="true" /> Business event · {event.category.name}</p>
      {mode === "detail" ? <h1 className="text-3xl font-bold">{event.title}</h1>
         : <MeasuredLink ticket={ticket} kind="details" href={href} className={styles.textLink}>{event.title}</MeasuredLink>}
      <p><CalendarDays className="inline" size={16} aria-hidden="true" /> {formatDiscoverDate(event.start_time.toISOString(), event.timezone)} · {event.timezone}</p>
      <p><MapPin className="inline" size={16} aria-hidden="true" /> {event.business.address}</p>
      {event.price && <p>{event.price}</p>}
      {mode === "detail" && event.description && <p className={styles.bio}>{event.description}</p>}
    </div>
  </article>;
  return ticket ? <OrganicMeasurement ticket={ticket} kind={mode === "detail" ? "view" : "impression"}>{card}</OrganicMeasurement> : card;
}
