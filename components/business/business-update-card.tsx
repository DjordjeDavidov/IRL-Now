import { Building2, CalendarDays, MapPin } from "lucide-react";
import { businessEventHref } from "@/lib/business";
import { formatDistanceToNow } from "@/lib/utils";
import type { BusinessUpdateCardData } from "@/server/business-updates";
import styles from "@/components/moments/moments.module.css";
import { OrganicMeasurement, MeasuredLink } from "@/components/monetization/measurement";
import { analyticsTicket } from "@/server/business-analytics";
import { ProfileAvatar } from "@/components/profile/profile-avatar";

export function BusinessUpdateCard({ update, viewerId }: { update: BusinessUpdateCardData; viewerId?: string }) {
  const ticket = analyticsTicket(viewerId, update.id, "update");
  const eventTicket = update.event && analyticsTicket(viewerId, update.event.id, "event");
  const content = <article className={styles.tile} id={`update-${update.id}`}>
    <div className={styles.actions}><ProfileAvatar name={update.business.name} image={update.business.logo_url} />
      <div><MeasuredLink ticket={ticket} kind="engagement" href={`/business/${update.business.id}`}><strong>{update.business.name}</strong></MeasuredLink>
        <p className={styles.muted}><Building2 size={13} className="inline" aria-hidden /> Business update · {formatDistanceToNow(update.created_at)}</p></div>
    </div>
    {update.image && (
      // eslint-disable-next-line @next/next/no-img-element -- Same-origin data served through business visibility.
      <img src={update.image} alt="Business update photo" loading="lazy" />
    )}
    {update.content && <p className="whitespace-pre-wrap break-words">{update.content}</p>}
    {update.show_venue && <p className={styles.muted}><MapPin size={14} className="inline" aria-hidden /> {update.business.address}</p>}
    {update.event && <MeasuredLink ticket={eventTicket || null} kind="details" className="underline" href={businessEventHref(update.business.id, update.event.id)}>
      <CalendarDays size={15} className="inline" aria-hidden /> {update.event.title}</MeasuredLink>}
  </article>;
  return ticket ? <OrganicMeasurement ticket={ticket} kind="impression">{content}</OrganicMeasurement> : content;
}
