"use client";

import { useActionState } from "react";
import { connectionAction, profileSafetyAction } from "@/actions/connections";
import { initialInteractionState } from "@/lib/interaction-state";
import type { ConnectionOperation, ConnectionState } from "@/lib/connections";
import buttons from "@/components/plans/plans.module.css";
import styles from "./profile-sprint.module.css";

function ConnectionForm({ userId, operation, children, secondary }: {
  userId: string; operation: ConnectionOperation; children: string; secondary?: boolean;
}) {
  const [state, action, pending] = useActionState(connectionAction, initialInteractionState);
  return <form action={action}>
    <input name="userId" value={userId} type="hidden" />
    <input name="operation" value={operation} type="hidden" />
    <button type="submit" disabled={pending} className={secondary ? buttons.secondary : buttons.primary}>{pending ? "Updating…" : children}</button>
    {state.status === "error" && <p role="alert" className={styles.error}>{state.message}</p>}
  </form>;
}

export function ConnectionControls({ userId, state }: { userId: string; state: ConnectionState | null }) {
  if (state === null) return null;
  if (state === "none") return <ConnectionForm userId={userId} operation="request">Connect</ConnectionForm>;
  return <div className={styles.actions}>
    {state === "received" && <>
      <ConnectionForm userId={userId} operation="accept">Accept request</ConnectionForm>
      <ConnectionForm userId={userId} operation="decline" secondary>Decline</ConnectionForm>
    </>}
    {state === "sent" && <>
      <span className={styles.meta}>Request pending</span>
      <ConnectionForm userId={userId} operation="cancel" secondary>Cancel request</ConnectionForm>
    </>}
    {state === "connected" && <>
      <span className={styles.meta}>Connected</span>
      <ConnectionForm userId={userId} operation="remove" secondary>Remove connection</ConnectionForm>
    </>}
  </div>;
}

export function ProfileSafety({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(profileSafetyAction, initialInteractionState);
  return <details className={styles.controls}>
    <summary>Safety options</summary>
    <form action={action}>
      <input name="userId" value={userId} type="hidden" />
      <button name="operation" value="block" type="submit" className={buttons.dangerOutline} disabled={pending}
        onClick={(event) => { if (!window.confirm("Block this account?")) event.preventDefault(); }}>Block account</button>
    </form>
    <form action={action} className={styles.stack}>
      <input name="userId" value={userId} type="hidden" />
      <label className={styles.field}>Report reason <textarea className={styles.input} name="reason" required minLength={5} maxLength={500} /></label>
      <button name="operation" value="report" type="submit" className={buttons.secondary} disabled={pending}>Submit report</button>
    </form>
    {state.message && <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? styles.error : styles.meta}>{state.message}</p>}
  </details>;
}
