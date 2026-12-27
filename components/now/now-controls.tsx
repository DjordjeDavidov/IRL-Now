"use client";

import { useRouter } from "next/navigation";
import { useActionState, type ReactNode } from "react";
import type { setNowAvailability } from "@/actions/now-mode";
import styles from "./now.module.css";

type Action = typeof setNowAvailability;
type Control = { operation: string; label: string; confirm?: string; primary?: boolean };

export function NowControls({ action, group, controls, children }: {
  action: Action; group?: string; controls: Control[]; children?: ReactNode;
}) {
  const router = useRouter();
  const [result, submit, pending] = useActionState(async (_: { ok: boolean; message: string }, form: FormData) => {
    const control = controls.find((item) => item.operation === form.get("operation"));
    if (!control) return { ok: false, message: "Choose an action." };
    if (control.confirm) {
      if (!window.confirm(control.confirm)) return { ok: true, message: "" };
      form.set("confirmed", "yes");
    }
    try {
      const next = await action(form);
      if (next.ok) {
        window.dispatchEvent(new Event("syncup:counts-refresh"));
        router.refresh();
      }
      return next;
    } catch {
      return { ok: false, message: "Could not complete this action. Try again." };
    }
  }, { ok: true, message: "" });
  return <form className={styles.form} action={submit}>
    {group && <input type="hidden" name="group" value={group} />}
    {children}
    <div className={styles.actions}>{controls.map((control) => <button type="submit" name="operation" value={control.operation}
      className={control.primary ? styles.primary : styles.secondary} key={control.operation} disabled={pending}>{control.label}</button>)}</div>
    {pending && <p className={styles.muted} role="status">Updating…</p>}
    {result.message && <p role={result.ok ? "status" : "alert"} className={result.ok ? styles.notice : styles.error}>{result.message}</p>}
  </form>;
}

