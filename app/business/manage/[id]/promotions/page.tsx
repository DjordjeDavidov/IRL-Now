import { notFound } from "next/navigation";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { CampaignControls, NewCampaign } from "@/components/monetization/campaign-controls";
import { PlanHeading } from "@/components/plans/plan-shell";
import styles from "@/components/monetization/commerce.module.css";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findManagedBusiness } from "@/server/business";
import { monetizationConfig, utcPeriods } from "@/server/monetization-config";
import { safeInterest } from "@/server/personalization";
import { activityIdPattern } from "@/server/plan-queries";
import { campaignWorkspace } from "@/server/promotions";

const money = (minor: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(minor / 100);

export default async function BusinessPromotions({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ event?: string; post?: string }>;
}) {
  const [viewer, { id }, query] = await Promise.all([getCurrentUserOrRedirect(), params, searchParams]);
  const business = activityIdPattern.test(id) ? await findManagedBusiness(viewer.id, id) : null;
  if (!business) notFound();
  const data = await campaignWorkspace(viewer.id, business.id);
  const now = new Date();
  const start = utcPeriods(now).day;
  const end = new Date(start.getTime() + 3 * 86_400_000);
  const categories = await prisma.activity_categories.findMany({ select: { slug: true }, orderBy: { name: "asc" } });
  const events = data?.events.map((event) => ({ id: event.id, title: event.title,
    category: event.category.slug, region: event.destination_approval?.region })) ?? [];
  const posts = data?.updates.map((post) => ({ id: post.id, title: post.content.slice(0, 100) || "Photo update" })) ?? [];
  const selected = events.some(({ id }) => id === query.event) ? `EVENT:${query.event}` :
    posts.some(({ id }) => id === query.post) ? `UPDATE:${query.post}` : "";
  const setup = monetizationConfig.promotion;
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Promotions" back={`/business/manage/${id}`} />
    <section className={styles.panel}><h2>New sandbox campaign</h2>
      <p className={styles.muted}>{money(setup.cpmMinor)} per 1,000 qualifying impressions at the example rate. No reach is guaranteed and no payments are collected.</p>
      {data && monetizationConfig.sandbox ? (events.length || posts.length ?
        <NewCampaign business={id} events={events} posts={posts} categories={categories.map(({ slug }) => slug).filter(safeInterest)}
          selected={selected} daily={(setup.minimum / 100).toFixed(2)} total={(setup.maximum / 100).toFixed(2)}
          start={start.toISOString().slice(0, 10)} end={end.toISOString().slice(0, 10)} />
        : <p>Add an eligible public event or publish an update first.</p>)
        : <p role="status">{data ? "Campaign setup is available only in the authorized sandbox." : "Campaign storage is unavailable."}</p>}
    </section>
    <section className={styles.panel}><h2>Campaign performance</h2>
      {!data?.campaigns.length && <p className={styles.muted}>No campaigns yet.</p>}
      {data?.campaigns.map((campaign) => {
        const target = (campaign.target_kind === "EVENT" ? events : posts).find((item) => item.id === campaign.target_id);
        return <article className={styles.metric} key={campaign.id}>
          <strong>{target?.title ?? "Unavailable content"}</strong>
          <p>{campaign.state.replaceAll("_", " ").toLowerCase()} · {campaign.area} · {campaign.category}</p>
          <p className={styles.muted}>{campaign.starts_at.toISOString().slice(0, 10)} to {campaign.ends_at.toISOString().slice(0, 10)} UTC</p>
          <p>{campaign.views} qualifying impressions · {campaign.clicks} detail clicks · {money(campaign.spent)} sandbox spend · {money(campaign.unused)} unused</p>
          {campaign.credits > 0 && <p>{money(campaign.credits)} sandbox credit</p>}
          <p className={styles.muted}>Snapshot {money(campaign.cpm_minor)} CPM · {money(campaign.daily_minor)} daily · {money(campaign.total_minor)} total</p>
          {monetizationConfig.sandbox && <CampaignControls business={id} id={campaign.id} state={campaign.state} canActivate={monetizationConfig.promotions} />}
        </article>;
      })}
    </section>
  </div></BusinessManagementShell>;
}
