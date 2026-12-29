import type { ReactNode } from "react";
import Link from "next/link";
import { LayoutGrid, Shield, Users } from "lucide-react";
import { adminSignOut } from "@/actions/admin";
import { ThemeSelect } from "@/components/theme-preference";
import controls from "@/components/plans/plans.module.css";
import { canStaff, isStaffRole, staffRoleLabel } from "@/server/admin/policy";
import styles from "./admin.module.css";

export function AdminHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <header className={styles.hero}><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</header>;
}

export function StaffSignOut() {
  return <form action={adminSignOut}><button className={controls.secondary}>Sign out of staff portal</button></form>;
}

export function AdminAuthShell({ children }: { children: ReactNode }) {
  return <main className={styles.auth}>
    <span className={styles.brand}>IRL Now <span className={styles.note}>Staff portal</span></span>
    {children}
  </main>;
}

export function AdminShell({ current, role, children }: { current: "home" | "security" | "staff"; role: string; children: ReactNode }) {
  return <div className={styles.frame}>
    <aside className={styles.sidebar}>
      <Link className={styles.brand} href="/admin" prefetch={false}>IRL Now Admin</Link>
      <nav aria-label="Administration">
        <Link href="/admin" prefetch={false} aria-current={current === "home" ? "page" : undefined}><LayoutGrid aria-hidden /> Overview</Link>
        {canStaff(role, "staff.read") && <Link href="/admin/staff" prefetch={false} aria-current={current === "staff" ? "page" : undefined}>
          <Users aria-hidden /> Staff</Link>}
        <Link href="/admin/security" prefetch={false} aria-current={current === "security" ? "page" : undefined}><Shield aria-hidden /> Security</Link>
      </nav>
      <div className={styles.account}>
        {isStaffRole(role) && <small className={styles.note}>{staffRoleLabel[role]}</small>}
        <ThemeSelect />
        <StaffSignOut />
      </div>
    </aside>
    <main className={styles.main}>{children}</main>
  </div>;
}
