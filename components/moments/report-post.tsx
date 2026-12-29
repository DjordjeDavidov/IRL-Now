"use client";

import { useActionState } from "react";
import { reportSocialPost } from "@/actions/moments";
import buttons from "@/components/plans/plans.module.css";
import styles from "./moments.module.css";

export function ReportPost({ id }: { id: string }) {
  const [state, submit, pending] = useActionState(reportSocialPost, { message: "" });
  return <details>
    <summary>Report post</summary>
    <form action={submit} className={styles.fields}>
      <input name="postId" value={id} type="hidden" />
      <label>Reason<textarea name="reason" required minLength={4} maxLength={500} /></label>
      <button className={buttons.secondary} disabled={pending}>{pending ? "Sending…" : "Send report"}</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  </details>;
}
