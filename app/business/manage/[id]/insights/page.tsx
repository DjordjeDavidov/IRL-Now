import Link from "next/link";
import { notFound } from "next/navigation";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/monetization/commerce.module.css";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findManagedBusiness } from "@/server/business";
import { readBusinessInsights } from "@/server/business-analytics";
import { monetizationConfig } from "@/server/monetization-config";
import { activityIdPattern } from "@/server/plan-queries";

export default async function BusinessInsights({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ days?: string }>;
}) {
  const [viewer, { id }, query] = await Promise.all([getCurrentUserOrRedirect(), params, searchParams]);
  const business = activityIdPattern.test(id) ? await findManagedBusiness(viewer.id, id) : null;
  if (!business) notFound();
  const data = await readBusinessInsights(viewer.id, business.id, Number(query.days ?? 30));
  const rows = data ? [
    ["Profile views", data.profileViews], ["Event views", data.eventViews], ["Impressions", data.impressions],
    ["Unique reach", data.reach], ["Engagement", data.engagement], ["Event detail clicks", data.details],
    ["Directions clicks", data.directions], ["Booking-link clicks", data.booking],
  ] as const : [];
  const max = Math.max(1, ...(data?.points.map(({ impressions }) => impressions) ?? []));
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Business insights" back={`/business/manage/${id}`} />
    <section className={styles.panel}><h2>{business.name}</h2>
      <nav className={styles.actions} aria-label="Date range">
        {[7, 30, 90].map((days) => <Link key={days} className={data?.range === days ? buttons.primary : buttons.secondary}
          aria-current={data?.range === days ? "page" : undefined} href={`?days=${days}`}>{days} days</Link>)}
      </nav>
      <p className={styles.muted}>Times are in UTC. Reach counts distinct signed-in viewers across the period. Clicks and views do not establish attendance or purchases.</p>
      {!data ? <p role="status">Insights storage is unavailable.</p> : <>
        {!monetizationConfig.analytics && <p role="status">New analytics collection is off.</p>}
        <dl className={styles.grid}>{rows.map(([label, value]) => <div key={label} className={styles.metric}>
          <dt>{label}</dt><dd>{value.toLocaleString("en-GB")}</dd>
        </div>)}</dl>
      </>}
    </section>
    {data && <section className={styles.panel}>
      <h2>Daily impressions</h2>
      {!data.points.length ? <p className={styles.muted}>No measured activity in this period.</p> :
        <div className={styles.chart}>{data.points.map(({ day, impressions }) => <div key={day} className={styles.bar}>
          <time dateTime={day}>{day}</time><meter min={0} max={max} value={impressions} aria-label={`${day} impressions`} /><span>{impressions}</span>
        </div>)}</div>}
    </section>}
  </div></BusinessManagementShell>;
}
