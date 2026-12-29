import Link from "next/link";
import { CalendarDays, CalendarPlus, ExternalLink, Mail, Pencil, Users } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { saveBusinessAction } from "@/actions/business";
import { BusinessAccessButton, BusinessNotificationPreference, InviteBusinessMember } from "@/components/business/business-access-form";
import { BusinessProfileForm } from "@/components/business/business-forms";
import { BusinessUpdateCard } from "@/components/business/business-update-card";
import { BusinessUpdateForm } from "@/components/business/business-update-form";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import review from "@/components/business/business-review.module.css";
import { PlanCover } from "@/components/plans/plan-media";
import { PlanHeading } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "@/components/profile/profile-sprint.module.css";
import { businessEventHref, businessNameForCategory } from "@/lib/business";
import { formatDiscoverDate } from "@/lib/discover";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findManagedBusiness } from "@/server/business";
import { getBusinessAccess, hasBusinessAccessTables } from "@/server/business-access";
import { publicBusinessUpdates } from "@/server/business-updates";
import { hasSocialFeed } from "@/server/social-schema";
import { hasCompletedBusinessOnboarding } from "@/server/onboarding";
import { activityIdPattern } from "@/server/plan-queries";
import { hasBusinessTables } from "@/server/sprint-five";

export default async function ManageBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const [viewer, { id }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const editing = id !== "new";
  const business = editing && activityIdPattern.test(id) ? await findManagedBusiness(viewer.id, id) : null;
  if (editing && !business) notFound();
  const social = Boolean(business) && await hasSocialFeed();
  const updates = social ? await publicBusinessUpdates(id, viewer.id) : [];
  if (!editing && !viewer.profile?.full_name && !await hasCompletedBusinessOnboarding(viewer.id)) redirect("/onboarding");
  const roles = Boolean(business) && await hasBusinessAccessTables();
  const ownsBusiness = business?.owner_id === viewer.id;
  const [access, preference] = await Promise.all([
    roles && ownsBusiness ? getBusinessAccess(viewer.id, id) : [],
    roles ? prisma.business_notification_preferences.findUnique({
      where: { business_id_user_id: { business_id: id, user_id: viewer.id } }, select: { email_updates: true },
    }) : null,
  ]);
  const managesTeam = roles && ownsBusiness;
  const team = access.filter((member) => member.accepted_at);
  const pending = access.filter((member) => !member.accepted_at);
  return <BusinessManagementShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title={business?.name ?? "Create business profile"} back="/business/manage" />
    {business && <section className={`${styles.panel} ${review.hero}`} aria-label="Business dashboard">
      {business.cover_url && <PlanCover url={business.cover_url} className={styles.cover} />}
      <div className={styles.rowName}><ProfileAvatar name={business.name} image={business.logo_url} large />
        <div><strong>{businessNameForCategory(business.category)} · {business.city}</strong>
          <p className={styles.meta}>{ownsBusiness ? "Owner" : "Manager"} · Unverified business</p></div>
      </div>
      <nav className={review.shortcuts} aria-label="Business actions">
        <Link className={review.shortcut} href={`/business/manage/${id}/events/new`}><CalendarPlus aria-hidden />Create event</Link>
        <Link className={review.shortcut} href={`/business/manage/${id}/insights`}>Business insights</Link>
        <Link className={review.shortcut} href={`/business/manage/${id}/promotions`}>Promotions</Link>
        <Link className={review.shortcut} href="#manage-events"><CalendarDays aria-hidden />Manage events</Link>
        <Link className={review.shortcut} href={`/business/${id}`}><ExternalLink aria-hidden />View public profile</Link>
        {social && <Link className={review.shortcut} href="#business-updates"><Pencil aria-hidden />Publish update</Link>}
        <Link className={review.shortcut} href="#edit-business"><Pencil aria-hidden />Edit business profile</Link>
        {managesTeam && <Link className={review.shortcut} href="#manage-team"><Users aria-hidden />Manage team</Link>}
        {(managesTeam || viewer.profile?.full_name) && <Link className={review.shortcut} href={managesTeam ? "#pending-invitations" : "/business/manage#business-invitations"}><Mail aria-hidden />Pending invitations{managesTeam && pending.length > 0 ? ` (${pending.length})` : ""}</Link>}
      </nav>
    </section>}
    {business && <section id="manage-events" className={`${styles.panel} ${review.section}`}>
      <h2>Business events</h2>
      {business.events.map((event) => <div className={styles.row} key={event.id}>
        <div><Link className={styles.textLink} href={businessEventHref(id, event.id)}>{event.title}</Link>
          <p className={styles.meta}>{formatDiscoverDate(event.start_time.toISOString(), event.timezone)}</p></div>
        <div className={styles.actions}><Link className={buttons.secondary} href={`/business/manage/${id}/events/${event.id}`}>Edit event</Link>
          <Link className={buttons.textButton} href={`/business/manage/${id}/promotions?event=${event.id}`}>Promote event</Link></div>
      </div>)}
      {!business.events.length && <p className={styles.meta}>No events published yet.</p>}
    </section>}
    {social && business && <section className={`${styles.panel} ${review.section}`} id="business-updates">
      <h2>Business updates</h2>
      <details><summary>Write an update</summary><BusinessUpdateForm business={id} events={business.events} /></details>
      {updates.map((update) => <div key={update.id}><BusinessUpdateCard update={update} />
        <Link className={buttons.textButton} href={`/business/manage/${id}/promotions?post=${update.id}`}>Boost post</Link>
        <details><summary>Edit or delete update</summary><BusinessUpdateForm business={id} events={business.events} update={update} /></details>
      </div>)}
      {!updates.length && <p className={styles.meta}>No updates published yet.</p>}
    </section>}
    {(business || await hasBusinessTables()) ? <div id="edit-business" className={review.section}>
      <BusinessProfileForm key={`${business?.logo_url ?? ""}:${business?.cover_url ?? ""}`}
        action={saveBusinessAction.bind(null, business?.id ?? null)} initial={{
          name: business?.name ?? "", category: business?.category ?? "", description: business?.description ?? "",
          address: business?.address ?? "", website: business?.website_url ?? "", contact: business?.public_contact ?? "",
          logo: business?.logo_url ?? "", cover: business?.cover_url ?? "",
        }} />
    </div> : <p className={styles.panel}>Business profiles require the pending database update.</p>}
    {roles && <section className={styles.panel}>
      <h2>Notification preferences</h2>
      <BusinessNotificationPreference id={id} enabled={preference?.email_updates ?? false} />
    </section>}
    {managesTeam && <section id="manage-team" className={`${styles.panel} ${review.section}`}>
      <h2>Manage team</h2>
      <InviteBusinessMember id={id} />
      {!team.length && <p className={styles.meta}>No managers have accepted access.</p>}
      {team.map((member) => <div className={styles.row} key={member.user_id}>
        <div><strong>@{member.member.username}</strong><p className={styles.meta}>Manager</p></div>
        <BusinessAccessButton id={id} userId={member.user_id} operation="remove" label="Revoke access" />
      </div>)}
    </section>}
    {managesTeam && <section id="pending-invitations" className={`${styles.panel} ${review.section}`}>
      <h2>Sent invitations</h2>
      {!pending.length && <p className={styles.meta}>No invitations awaiting a response.</p>}
      {pending.map((member) => <div className={styles.row} key={member.user_id}>
        <div><strong>@{member.member.username}</strong><p className={styles.meta}>{member.role === "OWNER" ? "Ownership transfer" : "Manager invitation"}</p></div>
        <BusinessAccessButton id={id} userId={member.user_id} operation="remove" label="Cancel invitation" />
      </div>)}
    </section>}
  </div></BusinessManagementShell>;
}
