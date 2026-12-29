"use client";

import { useActionState, useEffect, useState } from "react";
import { saveMomentAction } from "@/actions/moments";
import { PhotoField } from "@/components/create/photo-field";
import type { DraftStatus } from "@/components/create/draft-guard";
import { LocationAttribution, LocationPicker } from "@/components/location/location-picker";
import buttons from "@/components/plans/plans.module.css";
import type { CreateCommunity } from "@/lib/create-content";
import type { LocationSuggestion } from "@/lib/location";
import { momentCaptionMax, type MomentAudience } from "@/lib/social-feed";
import type { FormState } from "@/lib/validation";
import { FriendTagPicker, type TagPerson } from "./friend-tag-picker";
import styles from "./moments.module.css";

export type MomentFormOptions = {
  plans: { id: string; title: string }[];
  categories: { id: string; name: string }[];
  community?: CreateCommunity | null;
  profilePrivate: boolean;
  privatePhotos: boolean;
  preselectedPlan?: string;
  business?: { id: string; address: string };
};
export type MomentInitial = {
  id: string; caption: string; audience: MomentAudience; venue: string; date: string;
  plan: string; category: string; shared: boolean; image: string | null; tags: TagPerson[];
};

export function MomentForm({ options, initial, onStatus, onCancel }: {
  options: MomentFormOptions; initial?: MomentInitial; onStatus?: (status: DraftStatus) => void; onCancel?: () => void;
}) {
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [venue, setVenue] = useState(initial?.venue ?? options.business?.address ?? "");
  const [selection, setSelection] = useState<LocationSuggestion | null>(null);
  const [audience, setAudience] = useState<MomentAudience>(initial?.audience ?? (options.profilePrivate || options.community?.visibility === "PRIVATE" ? "FOLLOWERS_FRIENDS" : "PUBLIC"));
  const [share, setShare] = useState(Boolean(initial?.shared));
  const [tags, setTags] = useState(initial?.tags ?? []);
  const [dirty, setDirty] = useState(false);
  const [changedTags, setChangedTags] = useState(false);
  const business = options.business && venue === options.business.address && !selection ? options.business.id : "";
  const mapAllowed = audience === "PUBLIC" && !options.profilePrivate && options.community?.visibility !== "PRIVATE" &&
    Boolean((selection?.publicVenue && selection.point) || business || (initial?.shared && initial.venue === venue));
  const [state, submit, pending] = useActionState(async (previous: FormState, form: FormData) => {
    if (photo) form.set("image", photo.file);
    if (!initial && !photo) return { message: "Add a photo to share a Moment." };
    if (share && mapAllowed) form.set("shareOnMap", "yes");
    if (selection?.receipt) form.set("locationReceipt", selection.receipt);
    if (business) form.set("businessVenue", business);
    if (changedTags) form.set("editTags", "yes");
    for (const { id } of tags) form.append("friend_tags", id);
    return saveMomentAction(initial?.id ?? null, previous, form);
  }, { message: "" });
  useEffect(() => { onStatus?.({ dirty, pending: pending || working }); }, [dirty, onStatus, pending, working]);

  return <form className={styles.composer} action={submit} onChange={() => setDirty(true)}>
    <input type="hidden" name="community" value={options.community?.id ?? ""} />
    <div className={styles.composerPhoto}>
      {initial?.image && !photo && <figure>
        {/* eslint-disable-next-line @next/next/no-img-element -- Same-origin authenticated media. */}
        <img src={initial.image} alt="Current Moment photo" />
        <figcaption>Current photo</figcaption>
      </figure>}
      <PhotoField photo={photo} onPhoto={(value) => { setPhoto(value); setDirty(true); }} onWorking={setWorking} />
    </div>
    <div className={styles.fields}>
      <label>Caption (optional) <span className={styles.muted}>{caption.length} / {momentCaptionMax}</span>
        <textarea name="content" maxLength={momentCaptionMax} value={caption} onChange={(event) => setCaption(event.target.value)} rows={3} /></label>
      <LocationPicker name="location" label="Venue (optional)" mode="place" value={venue} onChange={(value) => {
        setVenue(value); setSelection(null); setShare(false); setDirty(true);
      }} onSelect={(value) => { setVenue(value.address); setSelection(value); setShare(false); setDirty(true); }} />
      {selection && <LocationAttribution credit={selection.credit} />}
      <label>Audience<select name="audience" value={audience} onChange={(event) => {
        setAudience(event.target.value as MomentAudience); setShare(false);
      }}><option value="PUBLIC">Public</option><option value="FOLLOWERS_FRIENDS">Followers & friends</option><option value="PRIVATE">Only me</option></select></label>
      <div className={styles.mapChoice}>
        <label><input type="checkbox" checked={share && mapAllowed} disabled={!mapAllowed} onChange={(event) => setShare(event.target.checked)} /> Show on public map</label>
        <p className={styles.muted}>{mapAllowed ? "Recent Moments can appear at this venue." : "Choose a confirmed public venue and a public audience to share on the map."}</p>
        {mapAllowed && <label>Map category (optional)<select name="category" defaultValue={initial?.category ?? ""}>
          <option value="">No category</option>{options.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
      </div>
      <details><summary>More options</summary>
        <div className={styles.fields}>
          <label>Experience date (optional)<input name="day" type="date" defaultValue={initial?.date} /></label>
          <label>Link a plan (optional)<select name="activity" defaultValue={initial?.plan ?? options.preselectedPlan ?? ""}>
            <option value="">No linked plan</option>{options.plans.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select></label>
          <FriendTagPicker people={tags} onChange={(value) => { setTags(value); setChangedTags(true); setDirty(true); }} />
        </div>
      </details>
      {!options.privatePhotos && <p role="status">Photo storage is currently unavailable.</p>}
      {state.message && <p role="alert" className={styles.error}>{state.message}</p>}
      <div className={styles.actions}>
        {onCancel && <button type="button" className={buttons.secondary} onClick={onCancel}>Cancel</button>}
        <button type="submit" className={buttons.primary} disabled={pending || working || (!initial && !options.privatePhotos)}>
          {pending ? "Saving Moment…" : initial ? "Save changes" : "Share Moment"}
        </button>
      </div>
    </div>
  </form>;
}
