import Link from "next/link";
import { redirect } from "next/navigation";
import { BusinessInvitations } from "@/components/business/business-invitations";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "@/components/profile/profile-sprint.module.css";
import { prisma } from "@/lib/prisma";
import { businessNameForCategory } from "@/lib/business";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getBusinessInvites, hasBusinessAccessTables, managedBusinessWhere } from "@/server/business-access";
import { hasCompletedBusinessOnboarding } from "@/server/onboarding";
import { hasBusinessTables } from "@/server/sprint-five";

export default async function BusinessesPage() {
  const viewer = await getCurrentUserOrRedirect();
  const personal = Boolean(viewer.profile?.full_name);
  if (!personal && !await hasCompletedBusinessOnboarding(viewer.id)) redirect("/onboarding");
  const [ready, roles] = await Promise.all([hasBusinessTables(), hasBusinessAccessTables()]);
  const [businesses, invitations] = await Promise.all([
    ready ? prisma.business_profiles.findMany({
      where: managedBusinessWhere(viewer.id, roles), select: { id: true, name: true, category: true, city: true, owner_id: true, logo_url: true },
      orderBy: { name: "asc" },
    }) : [],
    personal && roles ? getBusinessInvites(viewer.id) : [],
  ]);
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Business management" back={personal ? "/profile" : undefined}>
      {ready && <Link href="/business/manage/new" className={buttons.primary}>Create business</Link>}
    </PlanHeading>
    {!personal && <div><Link href="/onboarding?personal=1" className={buttons.secondary}>Create a personal profile</Link></div>}
    <section className={styles.panel}>
      <h2>Your businesses</h2>
      {!ready && <p>Business profiles require the pending database update.</p>}
      {ready && businesses.length === 0 && <p className={styles.meta}>You don’t manage any business profiles yet.</p>}
      {businesses.map(({ id, name, category, city, owner_id, logo_url }) => <div className={styles.row} key={id}>
        <div className={styles.rowName}><ProfileAvatar name={name} image={logo_url} />
          <div><h3>{name}</h3><p className={styles.meta}>{businessNameForCategory(category)} · {city} · {owner_id === viewer.id ? "Owner" : "Manager"} · Unverified</p></div>
        </div>
        <Link href={`/business/manage/${id}`} className={buttons.secondary}>Open dashboard</Link>
      </div>)}
    </section>
    {personal && roles && <BusinessInvitations invitations={invitations} />}
  </div></BusinessManagementShell>;
}
