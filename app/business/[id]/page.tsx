import Link from "next/link";
import { notFound } from "next/navigation";
import { BusinessDirections, BusinessEventSummary, BusinessPublicShell } from "@/components/business/business-public";
import { PlanCover } from "@/components/plans/plan-media";
import buttons from "@/components/plans/plans.module.css";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "@/components/profile/profile-sprint.module.css";
import { businessNameForCategory } from "@/lib/business";
import { getCurrentUser } from "@/server/auth";
import { findPublicBusiness } from "@/server/business";
import { publicBusinessUpdates } from "@/server/business-updates";
import { BusinessUpdateCard } from "@/components/business/business-update-card";
import { hasSocialFeed } from "@/server/social-schema";
import { analyticsTicket } from "@/server/business-analytics";
import { MeasuredLink, OrganicMeasurement } from "@/components/monetization/measurement";
import { activityIdPattern } from "@/server/plan-queries";

export default async function BusinessProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, viewer] = await Promise.all([params, getCurrentUser()]);
  const business = activityIdPattern.test(id) ? await findPublicBusiness(id, viewer?.id) : null;
  if (!business) notFound();
  const social = await hasSocialFeed();
  const updates = social ? await publicBusinessUpdates(id, viewer?.id) : [];
  const ticket = analyticsTicket(viewer?.id, id, "profile");
  return <BusinessPublicShell viewer={viewer}>
    <OrganicMeasurement ticket={ticket} kind="view"><section className={`${styles.panel} ${styles.stack}`}>
      {business.cover_url && <PlanCover url={business.cover_url} className={styles.cover} />}
      <div className={styles.personTitle}><ProfileAvatar name={business.name} image={business.logo_url} large />
        <div><h1>{business.name}</h1><p className={styles.meta}>{businessNameForCategory(business.category)} · Unverified business</p></div>
      </div>
      {business.description && <p className={styles.bio}>{business.description}</p>}
      <p>{business.address}</p>
      {business.public_contact && <p>Public contact · {business.public_contact}</p>}
      <BusinessDirections business={business} ticket={ticket} />
      <div className={styles.actions}>
        {business.website_url && <MeasuredLink ticket={ticket} kind="engagement" href={business.website_url} className={buttons.primary} target="_blank" rel="noreferrer">Visit website</MeasuredLink>}
        {viewer && <Link className={buttons.secondary} href={`/create?type=plan&businessVenue=${business.id}`}>Plan a visit</Link>}
        {viewer?.profiles?.full_name && social && <Link className={buttons.secondary} href={`/create?type=moment&momentVenue=${business.id}`}>Post a Moment here</Link>}
      </div>
    </section></OrganicMeasurement>
    {social && <section className={styles.panel} aria-label="Posts and updates">
      <h2>Posts and updates</h2>
      {updates.length ? updates.map((update) => <BusinessUpdateCard key={update.id} update={update} viewerId={viewer?.id} />) : <p className={styles.meta}>No updates published yet.</p>}
    </section>}
    <section className={styles.panel}>
      <h2>Upcoming business events</h2>
      {business.events.map((event) => <BusinessEventSummary key={event.id} event={event} ticket={analyticsTicket(viewer?.id, event.id, "event")} />)}
      {!business.events.length && <p className={styles.meta}>No upcoming business events.</p>}
    </section>
  </BusinessPublicShell>;
}
