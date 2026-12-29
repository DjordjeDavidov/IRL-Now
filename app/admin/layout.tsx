import type { Metadata } from "next";
import type { ReactNode } from "react";
import brand from "@/components/landing/landing.module.css";
import styles from "@/components/admin/admin.module.css";

export const metadata: Metadata = {
  title: { default: "IRL Now Admin", template: "%s | IRL Now Admin" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className={`${brand.surface} ${styles.root}`}>{children}</div>;
}
