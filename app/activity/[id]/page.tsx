import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Globe2, MapPin, MessageCircle, Settings, Users } from "lucide-react";
import { joinActivityPostAction, leaveActivityPostAction, toggleSaveAction } from "@/actions/feed";
import { MessageCreatorButton } from "@/components/activity/message-creator-button";
import { PlanActionForm, PlanSave, PlanShare } from "@/components/plans/plan-controls";
import { PlanCover, PlanFacts } from "@/components/plans/plan-media";
import { PlanHost, PlanPeople } from "@/components/plans/plan-people";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import styles from "@/components/plans/plans.module.css";
import { planCapacityLabel, planSpotsLeft, planState, planVisibilityLabel } from "@/lib/plans";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { businessEventHref } from "@/lib/business";
import { findPlanBusinessLink } from "@/server/business";
import { getPlan } from "@/server/plan-queries";
import { hasPlanChat } from "@/server/chat-access";
import { getPublicPlanLocation } from "@/server/public-location-query";
import { LocationActions } from "@/components/location/location-actions";
import { discoverHref, readDiscoverFilters } from "@/lib/discover";
import { hasSocialFeed } from "@/server/social-schema";

export const metadata = { title: "Plan details | IRL Now" };

export default async function ActivityDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; discover?: string }>;
}) {
  const [viewer, { id }, { status, discover }] = await Promise.all([getCurrentUserOrRedirect(), params, searchParams]);
  const activity = await getPlan(viewer.id, id);
  if (!activity) notFound();
  const publicVenue = activity.invite_visibility === "PUBLIC" && activity.communities?.visibility !== "PRIVATE";
  const [location, businessLink] = await Promise.all([
    publicVenue && activity.location_text ? getPublicPlanLocation(viewer.id, activity.id) : null,
    findPlanBusinessLink(activity.id, viewer.id),
  ]);

  const host = activity.creator_id === viewer.id;
  const joined = activity.activity_participants.length > 0;
  const count = activity._count.activity_participants;
  const capacity = activity.max_participants;
  const state = planState(activity.status, activity.start_time, count, capacity, new Date());
  const closed = state === "cancelled" || state === "ended";
  const showPlanChat = (joined || host) && await hasPlanChat();
  const showMoment = state === "ended" && (joined || host) && await hasSocialFeed();
  const spots = planSpotsLeft(capacity, count);
  const post = activity.posts[0];
  const destination = `/activity/${id}`;
  const discoverBack = typeof discover === "string" && discover.length <= 2000
    && (discover === "/explore" || discover.startsWith("/explore?"))
    ? discoverHref(readDiscoverFilters(new URLSearchParams(discover.slice("/explore".length))))
    : null;

  return (
    <PlanShell viewer={viewer}>
      <PlanHeading title="Plan details" back={discoverBack ?? (closed ? "/my-plans?tab=past" : host || joined ? "/my-plans" : "/explore?tab=events")} />
      {status === "published" && host && <p className={styles.successBox} role="status">Plan published.</p>}
      <PlanCover url={activity.image_url} category={activity.activity_categories?.slug} className={styles.heroCover} />
      <div className={styles.detailsGrid}>
        <section className={styles.detailsIntro} aria-labelledby="plan-title">
          <div className={styles.badgeRow}>
            {activity.activity_categories && <span className={styles.tag}>{activity.activity_categories.name}</span>}
            {host && <span className={styles.tag}>Hosting</span>}
            {state !== "open" && <span className={styles.statusMuted}>{state === "full" ? "Full" : state === "ended" ? "Ended" : "Cancelled"}</span>}
          </div>
          <h2 className={styles.planTitle} id="plan-title">{activity.title}</h2>
          <PlanFacts date={activity.start_time} venue={activity.location_text} city={activity.city} country={activity.country} />
          <PlanHost host={activity.host} />
          {businessLink?.event && <p className={styles.muted}>Linked business event · <Link className={styles.textButton} href={businessEventHref(businessLink.event.business_id, businessLink.event.id)}>{businessLink.event.title}</Link></p>}
          {businessLink?.business && <p className={styles.muted}>Linked business venue · <Link className={styles.textButton} href={`/business/${businessLink.business.id}`}>{businessLink.business.name}</Link></p>}
          {activity.description && <p className={styles.description}>{activity.description}</p>}
        </section>
        <aside className={styles.detailActions} aria-label="Plan actions">
          {closed ? (
            <div className={styles.empty}>
              <p>{state === "cancelled" ? "This plan was cancelled." : "This plan has ended."}</p>
              <Link className={styles.secondary} href="/my-plans?tab=past">Back to my plans</Link>
            </div>
          ) : host ? (
            <>
              <Link className={styles.primary} href={`${destination}/manage`}><Settings aria-hidden="true" />Manage plan</Link>
              <Link className={styles.secondary} href={`${destination}/edit`}>Edit plan</Link>
            </>
          ) : joined ? (
            <>
              <p className={styles.successBox}><Check aria-hidden="true" /> You’re going</p>
              <PlanActionForm action={leaveActivityPostAction} id={id} label="Leave plan" className={styles.secondary}
                confirmation={{ title: "Leave this plan?", description: "Your spot will become available.", back: "Keep my spot" }} />
            </>
          ) : state === "full" ? (
            <button type="button" className={styles.primary} disabled>Plan full</button>
          ) : (
            <PlanActionForm id={id} action={joinActivityPostAction} label="Join plan" />
          )}
          <div className={styles.splitActions}>
            {post && !closed && <PlanSave postId={post.id} saved={post.post_saves.length > 0} action={toggleSaveAction} />}
            <PlanShare path={destination} />
          </div>
          {closed && host && (activity.status === "OPEN" || activity.status === "FULL") && <Link href={`${destination}/manage`} className={styles.secondary}><Settings aria-hidden="true" />Manage plan</Link>}
          {showPlanChat && <Link className={styles.secondary} href={`/chats/plan/${id}`}><MessageCircle aria-hidden="true" />Plan chat</Link>}
          {showMoment && <Link className={styles.secondary} href={`/create?type=moment&plan=${id}`}>Post a Moment</Link>}
          {(joined || host) && !closed && activity.communityChat && (
            <Link className={styles.secondary} href={activity.communityChat}><MessageCircle aria-hidden="true" />Community chat</Link>
          )}
          {!host && !closed && activity.host && <MessageCreatorButton creatorId={activity.host.id} className={styles.secondary} />}
          {activity.location_text && (
            <div>
              <div className={styles.locationPreview}><MapPin aria-hidden="true" />
                <div><strong>{activity.location_text}</strong><p className={styles.muted}>{activity.city || "Meeting point"}</p></div>
              </div>
              <LocationActions address={activity.location_text} point={location?.point} external={publicVenue} credit={location?.credit} />
            </div>
          )}
          <div className={styles.planSettings}>
            <p><Globe2 aria-hidden="true" />{planVisibilityLabel(activity.invite_visibility, activity.communities)}</p>
            <p><Users aria-hidden="true" />{capacity === null ? "Unlimited capacity" : `Capacity: ${capacity}, including the host`}</p>
            {activity.communities && <Link href={`/communities/${activity.communities.slug}`}>{activity.communities.name}</Link>}
          </div>
        </aside>
        <section className={styles.detailsPeople} aria-labelledby="plan-people">
          <div className={styles.sectionHeading}>
            <h2 id="plan-people">{closed ? `${count} signed up` : `${planCapacityLabel(capacity, count)} going`}</h2>
            {!closed && spots !== null && <span className={styles.tag}>{state === "full" ? "Full" : `${spots} ${spots === 1 ? "spot" : "spots"} left`}</span>}
          </div>
          <PlanPeople host={activity.host} people={activity.people} historical={closed} />
          {closed && host && <Link className={styles.secondary} href="/create">Make another plan</Link>}
        </section>
      </div>
    </PlanShell>
  );
}
