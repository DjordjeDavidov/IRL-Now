"use client";

import { useActionState, useState } from "react";
import { changeCampaignAction, createCampaignAction } from "@/actions/promotions";
import { ActionMessage } from "./membership-controls";
import buttons from "@/components/plans/plans.module.css";
import styles from "./commerce.module.css";

const initial = { message: "" };
type Choice = { id: string; title: string; category?: string; region?: string };

export function NewCampaign({ business, events, posts, categories, selected, daily, total, start, end }: {
  business: string; events: Choice[]; posts: Choice[]; categories: string[]; selected: string;
  daily: string; total: string; start: string; end: string;
}) {
  const [target, setTarget] = useState(selected);
  const [state, action, pending] = useActionState(createCampaignAction.bind(null, business), initial);
  const [kind, id] = target.split(":");
  const choice = (kind === "EVENT" ? events : posts).find((item) => item.id === id);
  return <form action={action} className={styles.fields}>
    <label>Public content
      <select name="target" value={target} onChange={(event) => setTarget(event.target.value)} required>
        <option value="">Choose an event or update</option>
        <optgroup label="Promote event">{events.map((item) => <option key={item.id} value={`EVENT:${item.id}`}>{item.title}</option>)}</optgroup>
        <optgroup label="Boost post">{posts.map((item) => <option key={item.id} value={`UPDATE:${item.id}`}>{item.title}</option>)}</optgroup>
      </select>
    </label>
    {choice && <div className={styles.metric}><span className={styles.sponsored}>Sponsored preview</span>
      <strong>{choice.title}</strong><small>{choice.region ? `Local city or approved ${choice.region} region` : "Local city"}</small></div>}
    <div className={styles.grid}>
      <label>Objective<select name="objective"><option value="REACH">Reach</option><option value="DETAILS">Event or post details</option><option value="VISIT">Venue awareness</option></select></label>
      {kind === "EVENT" && choice?.category ? <label>Event category<input name="category" value={choice.category} readOnly /></label>
        : <label>Promotion category<select name="category" defaultValue="" required><option value="">Choose a category</option>
          {categories.map((category) => <option value={category} key={category}>{category.replaceAll("-", " ")}</option>)}</select></label>}
      <label>Start date (UTC)<input type="date" name="start" defaultValue={start} required /></label>
      <label>End date (exclusive, UTC)<input type="date" name="end" defaultValue={end} required /></label>
      <label>Daily budget (EUR)<input type="number" name="daily" min={daily} max={total} step=".01" defaultValue={daily} required /></label>
      <label>Total budget (EUR)<input type="number" name="total" min={daily} max={total} step=".01" defaultValue={total} required /></label>
    </div>
    {choice?.region && <label className={styles.check}><input name="region" type="checkbox" /> Use the approved wider event region</label>}
    <div><button className={buttons.primary} disabled={pending}>{pending ? "Creating…" : "Create draft"}</button></div>
    <ActionMessage state={state} />
  </form>;
}

export function CampaignControls({ business, id, state, canActivate }: { business: string; id: string; state: string; canActivate: boolean }) {
  const [result, action, pending] = useActionState(changeCampaignAction.bind(null, business, id), initial);
  if (["EXPIRED", "REJECTED", "CANCELLED"].includes(state)) return null;
  const [confirm, message] = ["cancel", "Cancel campaign"];
  return <form action={action} className={styles.fields}>
    <div className={styles.actions}>
      {state === "DRAFT" && <button className={buttons.primary} disabled={pending} name="operation" value="submit">Submit for review</button>}
      {canActivate && (state === "APPROVED" || state === "PAUSED") && <button className={buttons.primary} disabled={pending} name="operation" value="activate">
        {state === "PAUSED" ? "Resume sandbox" : "Activate sandbox"}</button>}
      {state === "ACTIVE" && <button className={buttons.secondary} disabled={pending} name="operation" value="pause">Pause</button>}
      <button className={buttons.secondary} disabled={pending} name="operation" value={confirm}
        onClick={(event) => { if (!window.confirm("Cancel this sandbox campaign?")) event.preventDefault(); }}>{message}</button>
    </div>
    <ActionMessage state={result} />
  </form>;
}
