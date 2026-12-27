"use client";

import { useActionState, useState } from "react";
import { changeBusinessAccessAction } from "@/actions/business-access";
import { saveBusinessNotificationPreference } from "@/actions/business";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import { initialInteractionState } from "@/lib/interaction-state";
import { TeamMemberPicker } from "./team-member-picker";

export function InviteBusinessMember({ id }: { id: string }) {
  const [status, action, pending] = useActionState(changeBusinessAccessAction, initialInteractionState);
  return <form action={action} className={styles.stack}>
    <input name="id" value={id} type="hidden" />
    <input name="operation" value="invite" type="hidden" />
    <div className={styles.fieldPair}>
      <TeamMemberPicker businessId={id} disabled={pending} />
      <label className={styles.field}>Access<select className={styles.input} name="role" defaultValue="MANAGER">
        <option value="MANAGER">Manager</option><option value="OWNER">Transfer ownership</option>
      </select></label>
    </div>
    <p className={styles.meta}>The recipient can respond in Notifications. An accepted ownership transfer gives the recipient control of this business.</p>
    <div><button className={buttons.primary} type="submit" disabled={pending}>Send invitation</button></div>
    {status.message && <p role={status.status === "error" ? "alert" : "status"}>{status.message}</p>}
  </form>;
}

export function BusinessAccessButton({ id, userId, operation, label, transfer }: {
  id: string; userId?: string; operation: "accept" | "decline" | "remove"; label: string; transfer?: boolean;
}) {
  const [status, action, pending] = useActionState(async (previous: typeof initialInteractionState, form: FormData) => {
    const updated = await changeBusinessAccessAction(previous, form);
    if (updated.status === "success") window.dispatchEvent(new CustomEvent("syncup:counts-refresh"));
    return updated;
  }, initialInteractionState);
  return <form action={action}>
    <input name="id" value={id} type="hidden" />
    <input name="operation" value={operation} type="hidden" />
    {userId && <input name="userId" value={userId} type="hidden" />}
    <button className={operation === "accept" ? buttons.primary : buttons.secondary} type="submit" disabled={pending}
      onClick={(event) => {
        if (transfer && !window.confirm("Accept ownership and responsibility for this business?")) event.preventDefault();
      }}>{pending ? "Updating…" : label}</button>
    {status.message && <p role={status.status === "error" ? "alert" : "status"}>{status.message}</p>}
  </form>;
}

export function BusinessNotificationPreference({ id, enabled }: { id: string; enabled: boolean }) {
  const [status, action, pending] = useActionState(saveBusinessNotificationPreference.bind(null, id), initialInteractionState);
  const [emailUpdates, setEmailUpdates] = useState(enabled);
  return <form action={action} className={styles.stack}>
    <label><input name="emailUpdates" type="checkbox" value="yes" checked={emailUpdates} onChange={(event) => setEmailUpdates(event.target.checked)} /> Business email updates</label>
    <p className={styles.meta}>This preference is stored separately from the public email and your sign-in address.</p>
    <div><button className={buttons.secondary} type="submit" disabled={pending}>Save preference</button></div>
    {status.message && <p role={status.status === "error" ? "alert" : "status"}>{status.message}</p>}
  </form>;
}
