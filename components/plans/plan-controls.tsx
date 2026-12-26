"use client";

import { Bookmark, Share2 } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { initialInteractionState, type InteractionState } from "@/lib/interaction-state";
import styles from "./plans.module.css";

type PlanAction = (state: InteractionState, form: FormData) => Promise<InteractionState>;

export function PlanActionForm({ action, id, label, className = styles.primary, confirmation }: {
  action: PlanAction; id: string; label: string; className?: string;
  confirmation?: { title: string; description: string; back: string };
}) {
  const [state, submit, pending] = useActionState(action, initialInteractionState);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  if (!confirmation) {
    return <form className={styles.actionForm} action={submit}>
      <input type="hidden" name="activityId" value={id} />
      <button type="submit" className={className} disabled={pending}>{pending ? "Please wait…" : label}</button>
      {state.message && <p role="status" className={state.status === "error" ? styles.fieldError : styles.muted}>{state.message}</p>}
    </form>;
  }

  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>{label}</button>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby={title}>
        <form className={styles.stack} action={submit}>
          <h2 id={title}>{confirmation.title}</h2>
          <p>{confirmation.description}</p>
          <input type="hidden" name="activityId" value={id} />
          {state.message && <p role="status" className={state.status === "error" ? styles.fieldError : styles.muted}>{state.message}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className={styles.secondary} onClick={() => dialog.current?.close()} disabled={pending}>{confirmation.back}</button>
            <button type="submit" className={styles.danger} disabled={pending}>{pending ? "Please wait…" : label}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function SaveButton({ saved }: { saved: boolean }) {
  const { pending } = useFormStatus();
  return <button className={styles.secondary} type="submit" aria-pressed={saved} disabled={pending}>
    <Bookmark aria-hidden="true" fill={saved ? "currentColor" : "none"} />{saved ? "Saved" : "Save"}
  </button>;
}

export function PlanSave({ postId, saved, action }: { postId: string; saved: boolean; action: (form: FormData) => Promise<void> }) {
  return <form action={action}><input type="hidden" name="postId" value={postId} /><SaveButton saved={saved} /></form>;
}

export function PlanShare({ path }: { path: string }) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    setLink(url);
    setCopied(false);
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Keep the selectable link available when clipboard access is restricted.
    }
  }

  return (
    <div>
      <button type="button" className={styles.secondary} onClick={share}><Share2 aria-hidden="true" />Share</button>
      {link && <label className={styles.field}>
        <span role="status">{copied ? "Plan link copied" : "Copy the plan link"}</span>
        <input type="url" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
      </label>}
    </div>
  );
}
