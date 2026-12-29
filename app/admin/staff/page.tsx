import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeading, AdminShell } from "@/components/admin/admin-shell";
import { EditStaffForm, InviteStaffForm } from "@/components/admin/admin-forms";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/admin/admin.module.css";
import { authorized, requireAdminPage } from "@/server/admin/access";
import { isStaffRole, staffRoleLabel } from "@/server/admin/policy";
import { staffDirectory } from "@/server/admin/staff";

export const metadata = { title: "Staff access" };

export default async function StaffPage() {
  const proof = await requireAdminPage("staff.read");
  const staff = await staffDirectory(proof);
  if (!staff) notFound();
  const fresh = authorized(proof, "staff.manage", true);
  const now = new Date();
  return <AdminShell role={proof.staff.role} current="staff">
    <AdminHeading title="Staff access" subtitle="Review staff accounts, access and invitations." />
    {fresh ? <section className={styles.panel}>
      <h2>Invite staff</h2>
      <p className={styles.note}>Use the exact ID of an existing, email-verified Supabase Auth identity. Access starts after that person completes MFA.</p>
      <InviteStaffForm />
    </section> : <section className={styles.panel}>
      <p className={styles.note}>A fresh authenticator check is required to change staff access.</p>
      <div><Link href="/admin/mfa/verify?returnTo=staff" prefetch={false} className={buttons.primary}>Verify again</Link></div>
    </section>}
    <section className={styles.panel}>
      <h2>Staff accounts</h2>
      {!staff.length && <p className={styles.note}>No staff accounts found.</p>}
      {staff.map((row) => {
        const invite = row.invitations[0];
        const state = row.recovery_pending ? "Recovery in progress"
          : row.status === "PENDING" ? invite && invite.expires_at > now ? "Invitation pending" : "Invitation expired" : row.status.toLowerCase();
        const role = isStaffRole(row.role) ? staffRoleLabel[row.role] : "Unknown role";
        return <div key={row.id} className={styles.item}>
          <p><strong>{role}</strong><span className={styles.badge}>{state}</span>{row.id === proof.staff.id && <span className={styles.badge}>You</span>}</p>
          <p className={styles.note}>Auth user <code>{row.auth_user_id}</code></p>
          {invite && <p className={styles.note}>Invitation expires <time dateTime={invite.expires_at.toISOString()}>
            {invite.expires_at.toLocaleString("en-GB", { timeZone: "UTC", timeZoneName: "short" })}</time></p>}
          {fresh && row.id !== proof.staff.id && isStaffRole(row.role) && <EditStaffForm id={row.id} role={row.role} status={row.status} />}
        </div>;
      })}
    </section>
  </AdminShell>;
}
