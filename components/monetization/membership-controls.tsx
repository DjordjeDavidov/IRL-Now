"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { sandboxMembershipAction, welcomeDismissal } from "@/actions/membership";
import { interestFeedbackAction, personalizationAction, savedSearchAction } from "@/actions/personalization";
import buttons from "@/components/plans/plans.module.css";
import type { FormState } from "@/lib/validation";
import styles from "./commerce.module.css";

const empty: FormState = { message: "" };
export function ActionMessage({ state }: { state: FormState }) {
  return state.message ? <p role={state.success ? "status" : "alert"} className={state.success ? styles.status : styles.error}>{state.message}</p> : null;
}

export function PersonalizationControls({ initial }: {
  initial: { organic_affinities: boolean; personalized_ads: boolean; analytics_opt_out: boolean; destination_events: boolean };
}) {
  const [state, action, pending] = useActionState(personalizationAction, empty);
  return <form action={action} className={styles.fields}>
    <label className={styles.check}><input type="checkbox" name="organic" defaultChecked={initial.organic_affinities} /> Learn from public plan interactions</label>
    <label className={styles.check}><input type="checkbox" name="ads" defaultChecked={initial.personalized_ads} /> Personalize sandbox promotions</label>
    <label className={styles.check}><input type="checkbox" name="destinations" defaultChecked={initial.destination_events} /> Explore major events elsewhere in Serbia</label>
    <label className={styles.check}><input type="checkbox" name="analyticsOptOut" defaultChecked={initial.analytics_opt_out} /> Opt out of business and activity measurements</label>
    <p className={styles.muted}>Reset clears learned history and feedback. Interests you added stay on your profile.</p>
    <div className={styles.actions}>
      <button disabled={pending} className={buttons.primary}>{pending ? "Saving…" : "Save preferences"}</button>
      <button disabled={pending} className={buttons.secondary} name="operation" value="reset">Reset learned interests</button>
    </div>
    <ActionMessage state={state} />
  </form>;
}

export function InterestSuggestion({ interest }: { interest: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(interestFeedbackAction, empty);
  if (state.success) return <ActionMessage state={state} />;
  return <aside className={styles.panel} aria-label="Interest suggestion">
    <p>Seems like you enjoy <strong>{interest.name}</strong>. Add it to your interests?</p>
    <form action={action} className={styles.actions}>
      <input type="hidden" name="interest" value={interest.id} />
      <button name="operation" value="add" disabled={pending} className={buttons.primary}>Add interest</button>
      <button name="operation" value="later" disabled={pending} className={buttons.secondary}>Not now</button>
      <button name="operation" value="dismiss" disabled={pending} className={buttons.textButton}>Not interested</button>
    </form>
    <ActionMessage state={state} />
  </aside>;
}

export function WelcomeGift({ title, body }: { title: string; body: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(async (): Promise<FormState> => {
    try { await welcomeDismissal(); return { message: "", success: true }; }
    catch { return { message: "Could not save your dismissal. Try again." }; }
  }, empty);
  useEffect(() => {
    if (state.success) dialog.current?.close();
    else if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [state.success]);
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="welcome-premium-title" onCancel={(event) => {
    event.preventDefault();
    event.currentTarget.querySelector("form")?.requestSubmit();
  }}>
    <div className={styles.panel}>
      <h2 id="welcome-premium-title">{title}</h2>
      <p>{body}</p>
      <div className={styles.actions}>
        <Link href="/membership" className={buttons.secondary}>View membership</Link>
        <form action={action}><button disabled={pending} className={buttons.primary}>{pending ? "Saving…" : "Got it"}</button></form>
      </div>
      <ActionMessage state={state} />
    </div>
  </dialog>;
}

export function SandboxMembership({ eventId }: { eventId: string }) {
  const [id, setId] = useState(eventId);
  const [state, action, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const response = await sandboxMembershipAction(previous, data);
    if (response.success) setId(crypto.randomUUID());
    return response;
  }, empty);
  return <form className={styles.fields} action={action}>
    <input name="event" type="hidden" value={id} />
    <label>Sandbox currency <select name="currency"><option value="EUR">EUR</option><option value="RSD">RSD</option></select></label>
    <div className={styles.actions}>
      <button disabled={pending} className={buttons.primary} name="operation" value="RENEW">{pending ? "Working…" : "Simulate renewal"}</button>
      <button disabled={pending} className={buttons.secondary} name="operation" value="CANCEL">Cancel at period end</button>
      <button disabled={pending} className={buttons.secondary} name="operation" value="REFUND">Simulate refund</button>
    </div>
    <ActionMessage state={state} />
  </form>;
}

export function SavedSearchControl({ terms, searchId }: { terms?: { q: string; city: string; category: string; time: string }; searchId?: string }) {
  const [state, action, pending] = useActionState(savedSearchAction, empty);
  return <form className={styles.fields} action={action}>
    {searchId ? <input name="searchId" type="hidden" value={searchId} /> : <>
      {Object.entries(terms ?? {}).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
      <label className={styles.check}><input name="alerts" type="checkbox" /> Notify me about new matching plans</label>
    </>}
    <div><button disabled={pending} className={buttons.secondary}>
      {pending ? "Saving…" : searchId ? "Remove search" : "Save search"}
    </button></div>
    <ActionMessage state={state} />
  </form>;
}
