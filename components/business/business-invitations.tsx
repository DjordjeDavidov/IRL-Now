import Link from "next/link";
import { BusinessAccessButton } from "@/components/business/business-access-form";
import brand from "@/components/landing/landing.module.css";
import fields from "@/components/profile/profile-sprint.module.css";
import type { getBusinessInvites } from "@/server/business-access";
import styles from "./business-review.module.css";

export function BusinessInvitations({ invitations, notificationCenter = false }: {
  invitations: Awaited<ReturnType<typeof getBusinessInvites>>;
  notificationCenter?: boolean;
}) {
  if (notificationCenter && !invitations.length) return null;
  return <section id="business-invitations" className={`${fields.panel} ${styles.section} ${notificationCenter ? `${brand.surface} ${styles.notificationPanel}` : ""}`} aria-labelledby="business-invitations-heading">
    <h2 id="business-invitations-heading">Pending business invitations</h2>
    {!invitations.length && <p className={fields.meta}>No pending business invitations.</p>}
    <div className={fields.list}>
      {invitations.map(({ businessId, name, role }) => <article key={businessId} id={`business-invite-${businessId}`} className={`${fields.row} ${styles.invitation}`}>
        <div>
          <h3>{name}</h3>
          <p className={fields.meta}>{role === "OWNER" ? "Ownership transfer" : "Manager invitation"}</p>
          {notificationCenter && <Link className={fields.textLink} href={`/business/manage#business-invite-${businessId}`}>Open invitation</Link>}
        </div>
        <div className={fields.actions}>
          <BusinessAccessButton id={businessId} operation="accept" label={role === "OWNER" ? "Accept ownership" : "Accept"} transfer={role === "OWNER"} />
          <BusinessAccessButton id={businessId} operation="decline" label="Decline" />
        </div>
      </article>)}
    </div>
  </section>;
}
