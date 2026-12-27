import Link from "next/link";
import { redirect } from "next/navigation";
import { BusinessAccessButton } from "@/components/business/business-access-form";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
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
      where: managedBusinessWhere(viewer.id, roles), select: { id: true, name: true, category: true, city: true, owner_id: true },
      orderBy: { name: "asc" },
    }) : [],
    personal && roles ? getBusinessInvites(viewer.id) : [],
  ]);
  const currentInvitations = invitations.filter(({ business, inviter_id }) => business.owner_id === inviter_id);
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Business management" back={personal ? "/profile" : undefined}>
      {ready && <Link href="/business/manage/new" className={buttons.primary}>Create business</Link>}
    </PlanHeading>
    {!personal && <div><Link href="/onboarding?personal=1" className={buttons.secondary}>Create a personal profile</Link></div>}
    <section className={styles.panel}>
      <h2>Your businesses</h2>
      {!ready && <p>Business profiles require the pending database update.</p>}
      {ready && businesses.length === 0 && <p className={styles.meta}>You don’t manage any business profiles yet.</p>}
      {businesses.map(({ id, name, category, city, owner_id }) => <div className={styles.row} key={id}>
        <div><h3>{name}</h3><p className={styles.meta}>{businessNameForCategory(category)} · {city} · {owner_id === viewer.id ? "Owner" : "Manager"} · Unverified</p></div>
        <Link href={`/business/manage/${id}`} className={buttons.secondary}>Manage</Link>
      </div>)}
    </section>
    {personal && roles && <section className={styles.panel}>
      <h2>Business invitations</h2>
      {currentInvitations.length === 0 && <p className={styles.meta}>No pending business invitations.</p>}
      {currentInvitations.map(({ business, business_id, role }) => <div key={business_id} className={styles.row}>
        <div><strong>{business.name}</strong><p className={styles.meta}>{role === "OWNER" ? "Ownership transfer" : "Manager invitation"}</p></div>
        <div className={styles.actions}>
          <BusinessAccessButton id={business_id} operation="accept" label={role === "OWNER" ? "Accept ownership" : "Accept invitation"} transfer={role === "OWNER"} />
          <BusinessAccessButton id={business_id} operation="decline" label="Decline invitation" />
        </div>
      </div>)}
    </section>}
  </div></BusinessManagementShell>;
}
