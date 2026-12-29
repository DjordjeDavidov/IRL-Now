import Link from "next/link";
import { AdminHeading, AdminShell } from "@/components/admin/admin-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/admin/admin.module.css";
import { requireAdminPage } from "@/server/admin/access";
import { canStaff } from "@/server/admin/policy";

export default async function AdminPage() {
  const { staff } = await requireAdminPage("portal.read");
  return <AdminShell role={staff.role} current="home">
    <AdminHeading title="Administration" subtitle="Manage staff access and the security of your staff session." />
    <div className={styles.two}>
      {canStaff(staff.role, "staff.read") && <section className={styles.panel}>
        <h2>Staff access</h2><p className={styles.note}>Review roles, staff membership and pending invitations.</p>
        <div><Link className={buttons.secondary} href="/admin/staff" prefetch={false}>Manage staff</Link></div>
      </section>}
      <section className={styles.panel}>
        <h2>Account security</h2><p className={styles.note}>Review your authenticators and revoke other staff sessions.</p>
        <div><Link className={buttons.secondary} href="/admin/security" prefetch={false}>Open security</Link></div>
      </section>
    </div>
  </AdminShell>;
}
