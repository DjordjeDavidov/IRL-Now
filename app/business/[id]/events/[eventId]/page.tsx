import Link from "next/link";
import { notFound } from "next/navigation";
import { BusinessDirections, BusinessEventSummary, BusinessPublicShell } from "@/components/business/business-public";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import { getCurrentUser } from "@/server/auth";
import { findPublicBusinessEvent } from "@/server/business";
import { activityIdPattern } from "@/server/plan-queries";

export default async function BusinessEventPage({ params }: { params: Promise<{ id: string; eventId: string }> }) {
  const [{ id, eventId }, viewer] = await Promise.all([params, getCurrentUser()]);
  const event = activityIdPattern.test(id) && activityIdPattern.test(eventId) ? await findPublicBusinessEvent(eventId, viewer?.id, id) : null;
  if (!event) notFound();
  const upcoming = event.start_time > new Date();
  const create = `/create?type=plan&businessEvent=${event.id}`;
  return <BusinessPublicShell viewer={viewer}>
    <Link href={`/business/${id}`} className={styles.textLink}>← {event.business.name}</Link>
    <BusinessEventSummary event={event} mode="detail" />
    <section className={`${styles.panel} ${styles.stack}`}>
      <h2>{upcoming ? "Attend the event" : "Event ended"}</h2>
      <BusinessDirections business={event.business} />
      {upcoming && <div className={styles.actions}>
        {event.booking_url && <a href={event.booking_url} target="_blank" rel="noreferrer" className={buttons.primary}>Book with the venue</a>}
        <Link href={viewer ? create : "/login"} className={buttons.secondary}>
          {viewer ? "Create a plan to go together" : "Log in to create a plan"}
        </Link>
      </div>}
    </section>
  </BusinessPublicShell>;
}
