"use client";

import { useActionState, useEffect, useState } from "react";
import { LocationAttribution, LocationPicker } from "@/components/location/location-picker";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import { businessCategories } from "@/lib/business";
import { businessProfilePhotoTypes, prepareBusinessProfilePhotos } from "@/lib/business-profile-media";
import { initialInteractionState, type InteractionState } from "@/lib/interaction-state";
import { deleteBusinessEventAction } from "@/actions/business";

type FormAction = (previous: InteractionState, form: FormData) => Promise<InteractionState>;
type FormValues = Record<string, string>;

function useBusinessForm(action: FormAction, initial: FormValues, profilePhotos = false) {
  const [values, setValues] = useState(initial);
  const [photos, setPhotos] = useState<Record<string, { file: File; preview?: string } | undefined>>({});
  const [state, submit, pending] = useActionState(async (previous: InteractionState, form: FormData) => {
    if (profilePhotos) {
      try { await prepareBusinessProfilePhotos(form); }
      catch (error) {
        return { status: "error", message: error instanceof Error ? error.message : "Choose a different image." } as const;
      }
    }
    return action(previous, form);
  }, initialInteractionState);
  function field(name: string) {
    return { name, value: values[name] ?? "", onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
    } };
  }
  function photo(name: string) {
    return { onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const selection = file && { file, preview: profilePhotos ? URL.createObjectURL(file) : undefined };
      setPhotos((current) => ({ ...current, [name]: selection }));
    } };
  }
  function save(form: FormData) {
    Object.entries(photos).forEach(([name, selection]) => { if (selection) form.set(name, selection.file); });
    submit(form);
  }
  return { field, photo, save, pending, state, photos };
}

function ProfilePhotoPreview({ preview, saved, cover }: { preview?: string; saved?: string; cover?: boolean }) {
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);
  const src = preview || saved;
  if (!src) return null;
  return <span className={cover ? styles.cover : styles.avatar}>
    {/* eslint-disable-next-line @next/next/no-img-element -- Stored or local preview media. */}
    <img src={src} alt={cover ? "Business banner preview" : "Business logo preview"} />
  </span>;
}

export function BusinessProfileForm({ action, initial }: { action: FormAction; initial: FormValues }) {
  const { field, photo, save, pending, state, photos } = useBusinessForm(action, initial, true);
  const [address, setAddress] = useState(initial.address ?? "");
  const [receipt, setReceipt] = useState("");
  return <form action={save} className={styles.form}>
    <div className={styles.columns}>
      <section className={`${styles.panel} ${styles.stack}`}>
        <h2>Business information</h2>
        <label className={styles.field}>Business name<input className={styles.input} {...field("name")} required minLength={2} maxLength={100} /></label>
        <label className={styles.field}>Category<select className={styles.input} {...field("category")} required>
          <option value="">Choose a category</option>
          {Object.entries(businessCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className={styles.field}>Description<textarea className={styles.input} {...field("description")} maxLength={2500} /></label>
        <label className={styles.field}>Website or booking URL<input type="url" className={styles.input} {...field("website")} maxLength={2048} /></label>
        <label className={styles.field}>Public contact (optional)<input className={styles.input} {...field("contact")} maxLength={120} /></label>
      </section>
      <section className={`${styles.panel} ${styles.stack}`}>
        <h2>Public venue & photos</h2>
        <div className={styles.field}>
          <label htmlFor="business-address">Business address</label>
          <LocationPicker id="business-address" name="address" value={address} mode="place" className={styles.input}
            placeholder="Search for your venue or street address"
            onChange={(value) => { setAddress(value); setReceipt(""); }}
            onSelect={(venue) => { setAddress(venue.address); setReceipt(venue.receipt ?? ""); }} />
          <input type="hidden" name="venueReceipt" value={receipt} />
          <small className={styles.meta}>Select an address to confirm the location on Discover Map.</small>
          <LocationAttribution />
        </div>
        <label className={styles.field}>Logo (optional)
          <ProfilePhotoPreview preview={photos.logo?.preview} saved={initial.logo} />
          <input type="file" className={styles.input} accept={businessProfilePhotoTypes} {...photo("logo")} disabled={pending} />
          {(photos.logo || initial.logo) && <span className={styles.meta}>{photos.logo?.file.name ?? "Saved logo"}</span>}
        </label>
        <label className={styles.field}>Banner (optional)
          <ProfilePhotoPreview preview={photos.cover?.preview} saved={initial.cover} cover />
          <input type="file" className={styles.input} accept={businessProfilePhotoTypes} {...photo("cover")} disabled={pending} />
          {(photos.cover || initial.cover) && <span className={styles.meta}>{photos.cover?.file.name ?? "Saved banner"}</span>}
        </label>
      </section>
    </div>
    {state.message && <p role="alert" className={styles.error}>{state.message}</p>}
    <div><button className={buttons.primary} type="submit" disabled={pending}>{pending ? "Saving…" : "Save business profile"}</button></div>
  </form>;
}

export function BusinessEventForm({ action, initial, categories, venue, editing }: {
  action: FormAction; initial: FormValues; categories: { id: string; name: string }[]; venue: string; editing: boolean;
}) {
  const { field, photo, save, pending, state, photos } = useBusinessForm(action, initial);
  return <form action={save} className={styles.form}>
    <div className={styles.columns}>
      <section className={`${styles.panel} ${styles.stack}`}>
        <h2>Event details</h2>
        <label className={styles.field}>Event name<input className={styles.input} {...field("title")} required minLength={2} maxLength={140} /></label>
        <label className={styles.field}>Category<select className={styles.input} {...field("categoryId")} required>
          <option value="">Choose a category</option>
          {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label className={styles.field}>Description<textarea className={styles.input} {...field("description")} maxLength={2500} /></label>
        <label className={styles.field}>Cover photo (optional)<input type="file" className={styles.input} accept={businessProfilePhotoTypes} {...photo("image")} />
          {photos.image && <span className={styles.meta}>{photos.image.file.name}</span>}
        </label>
      </section>
      <section className={`${styles.panel} ${styles.stack}`}>
        <h2>Venue, time & booking</h2>
        <p>{venue}</p>
        <div className={styles.fieldPair}>
          <label className={styles.field}>Date<input className={styles.input} type="date" {...field("date")} required /></label>
          <label className={styles.field}>Start time<input className={styles.input} type="time" {...field("time")} required /></label>
        </div>
        <label className={styles.field}>Event timezone<input className={styles.input} {...field("timezone")} required maxLength={80} aria-describedby="event-tz-hint" />
          <small id="event-tz-hint" className={styles.meta}>Use an IANA timezone such as Europe/Belgrade.</small>
        </label>
        <label className={styles.field}>Price (optional)<input className={styles.input} {...field("price")} maxLength={100} placeholder="Free or 1,500 RSD" /></label>
        <label className={styles.field}>External ticket or booking URL (optional)<input className={styles.input} type="url" {...field("booking")} maxLength={2048} /></label>
      </section>
    </div>
    {state.message && <p role="alert" className={styles.error}>{state.message}</p>}
    <div><button className={buttons.primary} type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save event" : "Publish event"}</button></div>
  </form>;
}

export function DeleteBusinessEvent({ id, businessId }: { id: string; businessId: string }) {
  const [state, action, pending] = useActionState(deleteBusinessEventAction, initialInteractionState);
  return <form action={action}>
    <input type="hidden" name="activityId" value={id} />
    <input type="hidden" name="businessId" value={businessId} />
    <button type="submit" className={buttons.dangerOutline} disabled={pending} onClick={(event) => {
      if (!window.confirm("Delete this business event? Linked user plans will keep their existing details.")) event.preventDefault();
    }}>Delete event</button>
    {state.message && <p role="status" className={state.status === "error" ? styles.error : styles.meta}>{state.message}</p>}
  </form>;
}
