import Link from "next/link";
import { AdminHeading, AdminShell } from "@/components/admin/admin-shell";
import { SecurityAction } from "@/components/admin/admin-forms";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/admin/admin.module.css";
import { adminLimits } from "@/lib/auth/admin-config";
import { authorized, requireAdminPage } from "@/server/admin/access";
import { recentAdminAudit } from "@/server/admin/staff";

export const metadata = { title: "Staff security" };

export default async function SecurityPage() {
  const proof = await requireAdminPage("security.self");
  const fresh = authorized(proof, "security.self", true);
  const audit = authorized(proof, "audit.read") ? await recentAdminAudit(proof) : null;
  const expires = new Date(proof.session.created_at.getTime() + adminLimits.absolute * 1000);
  return <AdminShell role={proof.staff.role} current="security">
    <AdminHeading title="Staff security" subtitle="Manage staff sessions and backup authenticators." />
    <section className={styles.panel}>
      <h2>Current staff session</h2>
      <p>Multi-factor authentication verified.</p>
      <p className={styles.note}>Absolute expiry <time dateTime={expires.toISOString()}>
        {expires.toLocaleString("en-GB", { timeZone: "UTC", timeZoneName: "short" })}</time>. Inactivity limit {Math.floor(adminLimits.idle / 60)} minutes.</p>
      {fresh ? <SecurityAction /> : <div><Link href="/admin/mfa/verify?returnTo=security" prefetch={false} className={buttons.primary}>Verify again</Link></div>}
    </section>
    <section className={styles.panel}>
      <h2>Trusted authenticators</h2>
      {proof.choices.map(({ id, name }) => <div key={id} className={styles.item}>
        <p>{name}{id === proof.session.factor_id && <span className={styles.badge}>Used in this session</span>}</p>
        {fresh && id !== proof.session.factor_id && <SecurityAction factor={id} />}
      </div>)}
      {fresh && proof.choices.length < adminLimits.factorLimit && <div>
        <Link href="/admin/mfa/setup?backup=1" className={buttons.secondary} prefetch={false}>Add backup authenticator</Link>
      </div>}
      {!fresh && <p className={styles.note}>Verify again to change authenticators.</p>}
      <p className={styles.note}>If you lose a device, sign in with a trusted backup. If you lose every factor, contact your verified project operator.</p>
    </section>
    {audit && <section className={styles.panel}>
      <h2>Recent staff audit events</h2>
      {!audit.length ? <p className={styles.note}>No audit events recorded.</p> :
        <div className={styles.table}><table>
          <thead><tr><th scope="col">Time (UTC)</th><th scope="col">Event</th><th scope="col">Actor</th>
            <th scope="col">Target</th><th scope="col">Result</th><th scope="col">Reason</th></tr></thead>
          <tbody>{audit.map((event) => <tr key={event.id}>
            <td className={styles.time}><time dateTime={event.created_at.toISOString()}>
              {event.created_at.toLocaleString("en-GB", { timeZone: "UTC" })}</time></td>
            <td>{event.action.toLowerCase().replaceAll("_", " ")}</td>
            <td title={event.actor_staff_id ?? undefined}>{event.actor_staff_id?.slice(0, 8) ?? "—"}</td>
            <td title={event.target_staff_id ?? undefined}>{event.target_staff_id?.slice(0, 8) ?? "—"}</td>
            <td>{event.result.toLowerCase()}</td><td>{event.reason?.toLowerCase().replaceAll("_", " ") ?? "—"}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
  </AdminShell>;
}
