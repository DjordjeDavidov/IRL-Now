import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe2, MessageCircle, Pencil, Users, Zap } from "lucide-react";
import { cancelPlanAction, endPlanAction } from "@/actions/plans";
import { PlanActionForm } from "@/components/plans/plan-controls";
import { PlanCover, PlanFacts } from "@/components/plans/plan-media";
import { PlanPeople } from "@/components/plans/plan-people";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import styles from "@/components/plans/plans.module.css";
import { planCapacityLabel, planSpotsLeft, planState, planVisibilityLabel } from "@/lib/plans";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasPlanChat } from "@/server/chat-access";
import { getPlan } from "@/server/plan-queries";

export const metadata = { title: "Manage plan | IRL Now" };

export default async function ManagePlanPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }>;
}) {
  const [viewer, { id }, { status }] = await Promise.all([getCurrentUserOrRedirect(), params, searchParams]);
  const activity = await getPlan(viewer.id, id, true);
  if (!activity) notFound();
  const count = activity._count.activity_participants;
  const capacity = activity.max_participants;
  const spots = planSpotsLeft(capacity, count);
  const state = planState(activity.status, activity.start_time, count, capacity, new Date());
  const closed = state === "cancelled" || state === "ended";
  const canClose = activity.status === "OPEN" || activity.status === "FULL";
  const showPlanChat = await hasPlanChat();
  const path = `/activity/${id}`;

  return (
    <PlanShell viewer={viewer}>
      <PlanHeading title="Manage plan" back={path} />
      {status === "updated" && <p className={styles.successBox} role="status">Plan updated.</p>}
      <div className={styles.manageGrid}>
        <section className={styles.manageOverview}>
          <PlanCover url={activity.image_url} category={activity.activity_categories?.slug} className={styles.heroCover} />
          <div className={styles.sectionHeading}>
            <h2 className={styles.planTitle}>{activity.title}</h2>
            <span className={styles.tag}>Hosting</span>
          </div>
          <PlanFacts date={activity.start_time} venue={activity.location_text} city={activity.city} country={activity.country} />
          <div className={styles.splitActions}>
            {!closed && <Link href={`${path}/edit`} className={styles.primary}><Pencil aria-hidden="true" />Edit plan</Link>}
            <Link href={path} className={styles.secondary}>View plan</Link>
            {showPlanChat && <Link href={`/chats/plan/${id}`} className={styles.secondary}><MessageCircle aria-hidden="true" />Plan chat</Link>}
            {!closed && activity.communityChat && <Link href={activity.communityChat} className={styles.secondary}><MessageCircle aria-hidden="true" />Community chat</Link>}
          </div>
        </section>
        <aside className={styles.manageSettings}>
          <section className={styles.panel}>
            <div className={styles.sectionHeading}>
              <h2>{closed ? "Signed up" : "Going"}</h2><strong>{planCapacityLabel(capacity, count)}</strong>
            </div>
            {capacity !== null && capacity > 0 && <progress className={styles.progress} max={capacity} value={Math.min(count, capacity)} aria-label="Filled spots" />}
            <p className={styles.muted}>{closed ? canClose ? "Sign-ups closed" : state === "cancelled" ? "Cancelled" : "Ended" : spots === null ? "Unlimited capacity" : `${spots} open ${spots === 1 ? "spot" : "spots"}`}</p>
          </section>
          <section className={styles.panel}>
            <h2>Plan settings</h2>
            <div className={styles.planSettings}>
              <p><Globe2 aria-hidden="true" />{planVisibilityLabel(activity.invite_visibility, activity.communities)}</p>
              <p><Zap aria-hidden="true" />{closed ? "Sign-ups closed" : "Eligible people can join while spots are open"}</p>
              <p><Users aria-hidden="true" />Capacity: {capacity ?? "Unlimited"}</p>
            </div>
            {canClose && closed && <PlanActionForm action={endPlanAction} id={id} label="End plan" className={styles.secondary}
              confirmation={{ title: "End this plan?", description: "Plan Chat will become read-only and the plan will stay in your history.", back: "Keep plan open" }} />}
            {canClose && (
              <PlanActionForm action={cancelPlanAction} id={id} label="Cancel plan" className={styles.dangerOutline}
                confirmation={{ title: "Cancel this plan?", description: "Sign-ups will close and the plan will stay in your history. Contact participants separately about the cancellation.", back: "Keep plan" }} />
            )}
          </section>
        </aside>
        <section className={`${styles.panel} ${styles.managePeople}`}>
          <h2>People · {planCapacityLabel(capacity, count)}</h2>
          <PlanPeople host={activity.host} people={activity.people} roster historical={closed} />
        </section>
      </div>
    </PlanShell>
  );
}
