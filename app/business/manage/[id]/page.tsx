import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { saveBusinessAction } from "@/actions/business";
import { BusinessAccessButton, BusinessNotificationPreference, InviteBusinessMember } from "@/components/business/business-access-form";
import { BusinessProfileForm } from "@/components/business/business-forms";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import { businessEventHref } from "@/lib/business";
import { formatDiscoverDate } from "@/lib/discover";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findManagedBusiness } from "@/server/business";
import { getBusinessAccess, hasBusinessAccessTables } from "@/server/business-access";
import { hasCompletedBusinessOnboarding } from "@/server/onboarding";
import { activityIdPattern } from "@/server/plan-queries";
import { hasBusinessTables } from "@/server/sprint-five";

export default async function ManageBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const [viewer, { id }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const editing = id !== "new";
  const business = editing && activityIdPattern.test(id) ? await findManagedBusiness(viewer.id, id) : null;
  if (editing && !business) notFound();
  if (!editing && !viewer.profile?.full_name && !await hasCompletedBusinessOnboarding(viewer.id)) redirect("/onboarding");
  const roles = Boolean(business) && await hasBusinessAccessTables();
  const ownsBusiness = business?.owner_id === viewer.id;
  const [access, preference] = await Promise.all([
    roles && ownsBusiness ? getBusinessAccess(viewer.id, id) : [],
    roles ? prisma.business_notification_preferences.findUnique({
      where: { business_id_user_id: { business_id: id, user_id: viewer.id } }, select: { email_updates: true },
    }) : null,
  ]);
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title={business?.name ?? "Create business profile"} back="/business/manage" />
    {business && <div className={styles.actions}>
      <span className={styles.meta}>{ownsBusiness ? "Owner" : "Manager"} · Unverified business</span>
      <Link href={`/business/${id}`} className={buttons.secondary}>Public profile</Link>
      <Link href={`/business/manage/${id}/events/new`} className={buttons.primary}>Create event</Link>
    </div>}
    {business || await hasBusinessTables()
      ? <BusinessProfileForm action={saveBusinessAction.bind(null, business?.id ?? null)} initial={{
        name: business?.name ?? "", category: business?.category ?? "", description: business?.description ?? "",
        address: business?.address ?? "", website: business?.website_url ?? "", contact: business?.public_contact ?? "",
      }} />
      : <p className={styles.panel}>Business profiles require the pending database update.</p>}
    {business && <section className={styles.panel}>
      <h2>Business events</h2>
      {business.events.map((event) => <div className={styles.row} key={event.id}>
        <div><Link className={styles.textLink} href={businessEventHref(id, event.id)}>{event.title}</Link>
          <p className={styles.meta}>{formatDiscoverDate(event.start_time.toISOString(), event.timezone)}</p></div>
        <Link className={buttons.secondary} href={`/business/manage/${id}/events/${event.id}`}>Edit event</Link>
      </div>)}
      {!business.events.length && <p className={styles.meta}>No events published yet.</p>}
    </section>}
    {roles && <section className={styles.panel}>
      <h2>Notification preferences</h2>
      <BusinessNotificationPreference id={id} enabled={preference?.email_updates ?? false} />
    </section>}
    {roles && ownsBusiness && <section className={styles.panel}>
      <h2>Business access</h2>
      <InviteBusinessMember id={id} />
      {access.map((member) => <div className={styles.row} key={member.user_id}>
        <div><strong>@{member.member.username}</strong><p className={styles.meta}>
          {member.accepted_at ? "Manager" : member.role === "OWNER" ? "Ownership offer pending" : "Manager invitation pending"}
        </p></div>
        <BusinessAccessButton id={id} userId={member.user_id} operation="remove" label={member.accepted_at ? "Revoke access" : "Cancel invitation"} />
      </div>)}
    </section>}
  </div></BusinessManagementShell>;
}
