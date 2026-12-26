import Link from "next/link";
import { CalendarDays, Plus, Users } from "lucide-react";
import { PlanCalendar } from "@/components/plans/plan-calendar";
import { PlanCover, PlanFacts } from "@/components/plans/plan-media";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import styles from "@/components/plans/plans.module.css";
import { myPlansBack, myPlansHref } from "@/lib/create-content";
import { planCapacityLabel, planLocalTime, planState, planTimeZone } from "@/lib/plans";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getMyPlans, type PlanSummary } from "@/server/plan-queries";

export const metadata = { title: "My plans | IRL Now" };

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: planTimeZone, weekday: "long", day: "numeric", month: "short",
});

export default async function MyPlansPage({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string }> }) {
  const [viewer, { tab, from }] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  const now = new Date();
  const past = tab === "past";
  const plans = await getMyPlans(viewer.id, now, past);
  const byDay = new Map<string, PlanSummary[]>();
  plans.forEach((plan) => {
    const { day } = planLocalTime(plan.start_time);
    const group = byDay.get(day);
    if (group) group.push(plan);
    else byDay.set(day, [plan]);
  });

  return (
    <PlanShell viewer={viewer}>
      <PlanHeading title="My plans" back={myPlansBack(from)}>
        <Link href={from === "profile" ? "/create?from=my-plans-profile" : "/create?from=my-plans"} className={styles.primary}><Plus aria-hidden="true" />Create plan</Link>
      </PlanHeading>
      <nav className={styles.tabs} aria-label="Plan history">
        <Link href={myPlansHref(from)} aria-current={past ? undefined : "page"}>Upcoming</Link>
        <Link href={myPlansHref(from, true)} aria-current={past ? "page" : undefined}>Past</Link>
      </nav>
      {plans.length === 0 ? (
        <section className={styles.empty}>
          <CalendarDays aria-hidden="true" />
          <h2>{past ? "No past plans yet" : "No upcoming plans yet"}</h2>
          <p>{past ? "Ended and cancelled plans will appear here." : "Create a plan or discover something to join."}</p>
          {!past && <Link className={styles.secondary} href="/explore?tab=events">Discover plans</Link>}
        </section>
      ) : (
        <div className={styles.listGrid}>
          <div className={styles.stack}>
            {Array.from(byDay, ([day, group]) => (
              <section className={styles.dayGroup} key={day} id={`plan-day-${day}`} aria-labelledby={`heading-${day}`}>
                <h2 id={`heading-${day}`}>{dayLabel.format(group[0].start_time)}</h2>
                {group.map((plan) => {
                  const isHost = plan.creator_id === viewer.id;
                  const count = plan._count.activity_participants;
                  const state = planState(plan.status, plan.start_time, count, plan.max_participants, now);
                  const ended = state === "ended" || state === "cancelled";
                  const path = `/activity/${plan.id}`;
                  return (
                    <article className={styles.listCard} key={plan.id}>
                      <Link href={path} className={styles.listCover} aria-label={`View ${plan.title}`}>
                        <PlanCover url={plan.image_url} category={plan.activity_categories?.slug} />
                      </Link>
                      <div className={styles.listInfo}>
                        <h3><Link href={path}>{plan.title}</Link></h3>
                        {plan.activity_categories && <p className={styles.factsLine}><CalendarDays aria-hidden="true" />{plan.activity_categories.name}</p>}
                        <PlanFacts date={plan.start_time} venue={plan.location_text} city={plan.city} />
                        <p className={styles.factsLine}><Users aria-hidden="true" />{ended ? `${count} signed up` : `${planCapacityLabel(plan.max_participants, count)} going`}</p>
                      </div>
                      <div className={styles.listActions}>
                        <div className={styles.badgeRow}>
                          {isHost && <span className={styles.tag}>Hosting</span>}
                          {!isHost && !ended && <span className={styles.going}>Going</span>}
                          {state !== "open" && <span className={styles.statusMuted}>{state === "full" ? "Full" : state === "ended" ? "Ended" : "Cancelled"}</span>}
                        </div>
                        <Link className={isHost && !ended ? styles.primary : styles.secondary} href={isHost && !ended ? `${path}/manage` : path}>{isHost && !ended ? "Manage" : "View plan"}</Link>
                      </div>
                    </article>
                  );
                })}
              </section>
            ))}
          </div>
          {!past && <PlanCalendar today={planLocalTime(now).day} planDays={[...byDay.keys()]} />}
        </div>
      )}
    </PlanShell>
  );
}
