import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./plans.module.css";

export function PlanHeading({ title, back, close, children }: {
  title: string; back?: string; close?: string; children?: ReactNode;
}) {
  return <header className={styles.heading}>
    {back && <Link className={styles.iconButton} href={back} aria-label="Back"><ArrowLeft aria-hidden="true" /></Link>}
    <h1>{title}</h1>
    {children}
    {close && <Link className={styles.iconButton} href={close} aria-label="Close"><X aria-hidden="true" /></Link>}
  </header>;
}
