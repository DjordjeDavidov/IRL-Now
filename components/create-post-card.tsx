"use client";
import { LocationAttribution, LocationPicker } from "@/components/location/location-picker";
import type { LocationSuggestion } from "@/lib/location";

import { CalendarDays, Link2, MapPin, Plus, Trash2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { HomeAvatar } from "@/components/home/home-media";
import { PhotoField } from "@/components/create/photo-field";
import { FriendTagPicker, type TagPerson } from "@/components/moments/friend-tag-picker";
import { Users } from "lucide-react";
import type { DraftStatus } from "@/components/create/draft-guard";
import type { CreateCommunity, CreateType, LinkablePlan } from "@/lib/create-content";
import type { FormState } from "@/lib/validation";
import planStyles from "@/components/plans/plans.module.css";
import styles from "@/components/create/create.module.css";

type Props = {
  type: Exclude<CreateType, "plan" | "moment">;
  action: (state: FormState, form: FormData) => Promise<FormState>;
  author: { name: string; avatarUrl: string | null; profilePrivate: boolean };
  community: CreateCommunity | null;
  plans: LinkablePlan[];
  onStatusChange: (status: DraftStatus) => void;
  privatePhotos: boolean;
  tagging?: boolean;
};

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
      {error && <small className={planStyles.fieldError} role="alert">{error}</small>}
    </label>
  );
}

function OptionalRow({ icon, label, value, children, error }: {
  icon: ReactNode; label: string; value?: string; error?: string; children: ReactNode;
}) {
  return <details className={styles.optionalRow} open={error ? true : undefined}>
    <summary>{icon}<span>{label}</span><span className={styles.rowValue}>{value || "Add"}</span></summary>
    <div className={styles.optionalBody}>{children}{error && <small className={planStyles.fieldError} role="alert">{error}</small>}</div>
  </details>;
}

export function CreatePostCard({ type, action, author, community, plans, onStatusChange, privatePhotos, tagging }: Props) {
  const [tags, setTags] = useState<TagPerson[]>([]);
  const [audience, setAudience] = useState<"public" | "followers_friends">("public");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [location, setLocation] = useState("");
  const [locationChoice, setLocationChoice] = useState<LocationSuggestion | null>(null);
  const [time, setTime] = useState("");
  const [activityId, setActivityId] = useState("");
  const [options, setOptions] = useState([{ id: 1, text: "" }, { id: 2, text: "" }]);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [changedOptions, setChangedOptions] = useState(false);
  const nextOption = useRef(3);
  const submitted = useRef(false);
  const [attempted, setAttempted] = useState<string | null>(null);
  const draftVersion = JSON.stringify([audience, title, content, location, time, activityId, options, photo?.url]);
  const restricted = audience === "followers_friends" || community?.visibility === "PRIVATE" || author.profilePrivate;
  const dirty = Boolean(title || content || location || time || activityId || photo || changedOptions || tags.length || audience !== "public");
  const usablePlans = plans.filter((plan) => audience !== "public" || plan.invite_visibility === "PUBLIC");

  const [state, submit, pending] = useActionState(async (previous: FormState) => {
    if (photo && restricted && !privatePhotos) {
      submitted.current = false;
      return { message: "Private photo storage is unavailable. Remove the photo to publish to this audience." };
    }
    const form = new FormData();
    form.set("composerType", type);
    form.set("inviteVisibility", audience);
    form.set("communityId", community?.id ?? "");
    form.set("content", content);
    if (type === "post") form.set("activityId", activityId);
    if (type === "alert") form.set("title", title);
    if (type === "poll") {
      form.set("pollQuestion", title);
      form.set("pollDeadline", time);
      for (const option of options) form.append("pollOptions", option.text);
    } else {
      form.set("locationText", location);
      if (locationChoice?.receipt) form.set("locationReceipt", locationChoice.receipt);
      form.set("contentTime", time);
    }
    if (photo) form.set("image", photo.file);
    if (type === "post" && tagging) for (const { id } of tags) form.append("friend_tags", id);
    try {
      return await action(previous, form);
    } finally {
      submitted.current = false;
    }
  }, { message: "" });

  useEffect(() => {
    onStatusChange({ dirty, pending: pending || working });
  }, [dirty, onStatusChange, pending, working]);

  const feedback = attempted === draftVersion ? state : undefined;
  const error = (name: string) => feedback?.errors?.[name]?.[0];
  const photoField = <PhotoField photo={photo} onPhoto={setPhoto} onWorking={setWorking} serverError={error("image")} />;

  return (
    <form className={styles.contentForm} action={submit} onSubmit={(event) => {
      if (pending || working || submitted.current) event.preventDefault();
      else {
        submitted.current = true;
        setAttempted(draftVersion);
      }
    }}>
      <div className={styles.authorBar}>
        <span><HomeAvatar name={author.name} url={author.avatarUrl} /><strong>{author.name}</strong></span>
        {community?.visibility === "PRIVATE" ? <span className={styles.contextBadge}>Community members</span> : (
          <select aria-label="Audience" value={audience} onChange={(event) => {
            const next = event.target.value as typeof audience;
            setAudience(next);
            if (next === "public" && plans.find((plan) => plan.id === activityId)?.invite_visibility === "FOLLOWERS_FRIENDS") setActivityId("");
          }}>
            <option value="public">Public</option><option value="followers_friends">Connections</option>
          </select>
        )}
      </div>
      {community && <p className={styles.context}>Posting in <strong>{community.name}</strong></p>}
      {restricted && !privatePhotos && photo && <p role="status" className={planStyles.fieldError}>Private photo storage is unavailable for this audience.</p>}
      {type === "post" && photoField}
      {type === "alert" && <Field label="Alert title" error={error("title")}><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="What’s the heads-up?" /></Field>}
      {type === "poll" && (
        <>
          <Field label="Question" error={error("pollQuestion")}><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={280} placeholder="Ask a question" /></Field>
          <fieldset className={styles.options}>
            <legend>Voting options</legend>
            {options.map((option, index) => <div className={styles.option} key={option.id}>
              <input aria-label={`Option ${index + 1}`} placeholder={`Option ${index + 1}`} maxLength={160} value={option.text}
                onChange={(event) => {
                  const value = event.target.value;
                  setChangedOptions(true);
                  setOptions((previous) => previous.map((item) => item.id === option.id ? { ...item, text: value } : item));
                }} />
              {options.length > 2 && <button className={planStyles.iconButton} type="button" aria-label={`Remove option ${index + 1}`}
                onClick={() => { setChangedOptions(true); setOptions((previous) => previous.filter((item) => item.id !== option.id)); }}><Trash2 aria-hidden="true" /></button>}
            </div>)}
            {error("pollOptions") && <small role="alert" className={planStyles.fieldError}>{error("pollOptions")}</small>}
            {options.length < 6 && <button type="button" className={planStyles.textButton} onClick={() => {
              const id = nextOption.current++;
              setChangedOptions(true);
              setOptions((previous) => [...previous, { id, text: "" }]);
            }}><Plus aria-hidden="true" />Add option</button>}
          </fieldset>
        </>
      )}
      <Field label={type === "alert" ? "Message" : type === "poll" ? "Description (optional)" : "Description"} error={error("content")}>
        <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={3} maxLength={type === "poll" ? 280 : 2000}
          placeholder={type === "alert" ? "Share the details…" : "Give it a description..."} />
      </Field>
      <div className={styles.optionalRows}>
        {type !== "poll" && <OptionalRow icon={<MapPin aria-hidden="true" />} label="Location" value={location} error={error("locationText")}>
          <LocationPicker label="Location" mode="place" value={location} placeholder="Search for a place or enter one manually"
            onChange={(value) => { setLocation(value); setLocationChoice(null); }}
            onSelect={(item) => { setLocation(item.address); setLocationChoice(item); }} />
          {locationChoice?.source === "geoapify" && <LocationAttribution credit={locationChoice.credit} />}
        </OptionalRow>}
        <OptionalRow icon={<CalendarDays aria-hidden="true" />} label={type === "post" ? "Date" : type === "alert" ? "Date & time" : "Voting deadline"}
          value={time.replace("T", " · ")} error={error(type === "poll" ? "pollDeadline" : "contentTime")}>
          <input type={type === "post" ? "date" : "datetime-local"} aria-label={type === "poll" ? "Voting deadline" : "Date"}
            value={time} onChange={(event) => setTime(event.target.value)} />
          {type !== "post" && <p className={planStyles.muted}>Belgrade time</p>}
        </OptionalRow>
        {type === "post" && tagging && <OptionalRow icon={<Users aria-hidden />} label="Tag friends" value={tags.length ? String(tags.length) : undefined}>
          <FriendTagPicker people={tags} onChange={setTags} />
        </OptionalRow>}
        {type === "post" && usablePlans.length > 0 && <OptionalRow icon={<Link2 aria-hidden="true" />} label="Link a plan"
          value={usablePlans.find(({ id }) => id === activityId)?.title} error={error("activityId")}>
          <select aria-label="Link a plan" value={activityId} onChange={(event) => setActivityId(event.target.value)}>
            <option value="">Choose a plan</option>
            {usablePlans.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </OptionalRow>}
      </div>
      {type !== "post" && <details className={styles.extraPhoto} open={photo || error("image") ? true : undefined}>
        <summary>Photo (optional)</summary>{photoField}
      </details>}
      {feedback?.message && <p role="alert" className={planStyles.errorBox}>{feedback.message}</p>}
      <button className={`${planStyles.primary} ${styles.publish}`} type="submit" disabled={pending || working}>{pending ? "Publishing…" : `Publish ${type}`}</button>
    </form>
  );
}
