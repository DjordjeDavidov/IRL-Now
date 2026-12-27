"use client";

import { Building2, Camera, Compass, MapPin } from "lucide-react";
import { useActionState, useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { CityFields, LocationAttribution, LocationPicker } from "@/components/location/location-picker";
import { InterestPicker } from "@/components/now/interest-picker";
import type { CatalogInterest } from "@/lib/now-mode";
import { businessCategories } from "@/lib/business";
import { businessProfilePhotoTypes, prepareBusinessProfilePhotos } from "@/lib/business-profile-media";
import { minimumPersonalAge, type OnboardingIntent } from "@/lib/onboarding";
import type { FormState } from "@/lib/validation";
import styles from "./onboarding.module.css";

type Action = (previous: FormState, form: FormData) => Promise<FormState>;
type Photo = { label: string; key: string; url?: string; required?: boolean };
type Choice = CatalogInterest;
type Fields = {
  name?: string; username?: string; interests?: string[]; favorites?: string[]; city?: string; country?: string; visibility?: "PRIVATE" | "PUBLIC";
  avatar?: string; category?: string; description?: string; address?: string; logo?: string; cover?: string;
};

function StepForm({ action, label = "Continue", businessPhotos = false, children }: {
  action: Action; label?: string; businessPhotos?: boolean; children: (file: (key: string, entry: File | undefined) => void) => ReactNode;
}) {
  const [result, submit, pending] = useActionState(async (previous: FormState, form: FormData) => {
    if (businessPhotos) {
      try { await prepareBusinessProfilePhotos(form); }
      catch (error) { return { message: error instanceof Error ? error.message : "Choose a different image." }; }
    }
    return action(previous, form);
  }, { message: "" });
  const [selected, setSelected] = useState<Record<string, File | undefined>>({});
  return <form action={(form) => {
    for (const [key, entry] of Object.entries(selected)) if (entry) form.set(key, entry);
    submit(form);
  }} className={styles.form}>
    <fieldset className={styles.fields} disabled={pending}>{children((key, entry) => setSelected((previous) => ({ ...previous, [key]: entry })))}</fieldset>
    {result.message && <p role="alert" className={styles.notice}>{result.message}</p>}
    <div className={styles.footer}><button className={styles.primary} type="submit" disabled={pending}>{pending ? "Saving…" : label}</button></div>
  </form>;
}

export function IntentChoice({ action, businessReady, personalOnly, switching }: {
  action: Action; businessReady: boolean; personalOnly: boolean; switching: boolean;
}) {
  const [intent, setIntent] = useState<OnboardingIntent>("PERSONAL");
  return <StepForm action={action}>
    {() => <>
      <legend className="sr-only">How do you want to use IRL Now?</legend>
      <div className={styles.choices}>
        <label className={styles.choice}>
          <input name="intent" type="radio" value="PERSONAL" checked={intent === "PERSONAL"} onChange={() => setIntent("PERSONAL")} />
          <Compass aria-hidden /><strong>Personal</strong><span>Find people, discover activities and make plans.</span>
        </label>
        {!personalOnly && <label className={styles.choice}>
          <input name="intent" type="radio" value="BUSINESS" checked={intent === "BUSINESS"} onChange={() => setIntent("BUSINESS")} disabled={!businessReady} />
          <Building2 aria-hidden /><strong>Business</strong><span>Manage a business profile, publish events and reach relevant audiences.</span>
        </label>}
      </div>
      {!personalOnly && !businessReady && <p className={styles.muted}>Business onboarding requires the database update.</p>}
      {switching && <p className={styles.muted}>Changing paths starts a new draft.</p>}
    </>}
  </StepForm>;
}

function ImageField({ photo, onChoose }: { photo: Photo; onChoose: (entry: File | undefined) => void }) {
  const [selection, setSelection] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (selection) return () => URL.revokeObjectURL(selection.url);
  }, [selection]);
  const preview = selection?.url ?? photo.url;
  return <label className={styles.photoField}>
    {preview ? (
      // eslint-disable-next-line @next/next/no-img-element -- Blob previews and configured Storage URLs.
      <img src={preview} alt="" className={photo.key === "cover" ? styles.coverPreview : styles.avatar} />
    ) : <span className={styles.avatar}><Camera size={22} aria-hidden /></span>}
    <span className={styles.label}>{photo.label}</span>
    <input type="file" className={styles.input} accept={businessProfilePhotoTypes} required={photo.required && !photo.url && !selection}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        setSelection(file ? { file, url: URL.createObjectURL(file) } : undefined);
        onChoose(file);
      }} />
  </label>;
}

export function OnboardingStep({ action, intent, step, initial, choices = [], savedAge = false }: {
  action: Action; intent: OnboardingIntent; step: number; initial: Fields; choices?: Choice[]; savedAge?: boolean;
}) {
  const [values, setValues] = useState<Record<string, string>>({
    name: initial.name ?? "", username: initial.username ?? "", description: initial.description ?? "",
    category: initial.category ?? "", visibility: initial.visibility ?? "PRIVATE",
  });
  const [address, setAddress] = useState(initial.address ?? "");
  const [venueReceipt, setVenueReceipt] = useState("");
  const [credit, setCredit] = useState<string>();
  function field(name: string) {
    return { name, value: values[name] ?? "", onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setValues((state) => ({ ...state, [name]: value }));
    } };
  }
  const personal = intent === "PERSONAL";
  const label = personal && step === 5 ? "Finish setup" : !personal && step === 3 ? "Create business profile" : "Continue";

  return <StepForm action={action} label={label} businessPhotos={!personal && step === 1}>{(file) => {
    if (personal && step === 1) return <label className={styles.label}>
      Date of birth<input type="date" className={styles.input} {...field("birthday")} required={!savedAge} />
      <span className={styles.muted}>
        {savedAge ? "Your eligibility is saved. Leave this blank to continue." : `You must be at least ${minimumPersonalAge} to create a personal profile.`}
      </span>
    </label>;
    if (personal && step === 2) return <>
      <ImageField photo={{ label: "Profile photo (optional)", key: "avatar", url: initial.avatar }} onChoose={(entry) => file("avatar", entry)} />
      <div className={styles.pair}>
        <label className={styles.label}>Display name<input className={styles.input} {...field("name")} required minLength={2} maxLength={100} autoComplete="name" /></label>
        <label className={styles.label}>Username<input className={styles.input} {...field("username")} required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" autoCapitalize="none" autoComplete="username" /></label>
      </div>
    </>;
    if (personal && step === 3) return <InterestPicker catalog={choices} name="interests" initial={initial.interests} favorites={initial.favorites} suggestions={Boolean(initial.favorites)} />;
    if (personal && step === 4) return <CityFields initialCity={initial.city} initialCountry={initial.country} className={styles.input} prefix="onboarding" />;
    if (personal) return <>
      <label className={styles.label}>Profile visibility<select className={styles.input} {...field("visibility")}>
        <option value="PRIVATE">Private</option><option value="PUBLIC">Public on IRL Now</option>
      </select></label>
      <p className={styles.muted}>Private profiles are visible to people you follow. You can change your visibility in Settings.</p>
      <div className={styles.info}><MapPin size={21} aria-hidden /><div><strong>Map sharing</strong><p>Your precise location stays private. You can choose to share a public meeting point when creating a plan.</p></div></div>
    </>;
    if (step === 1) return <>
      <div className={styles.pair}>
        <label className={styles.label}>Business name<input className={styles.input} {...field("name")} required minLength={2} maxLength={100} autoComplete="organization" /></label>
        <label className={styles.label}>Category<select className={styles.input} {...field("category")} required>
          <option value="">Choose a category</option>
          {Object.entries(businessCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      <label className={styles.label}>Description<textarea className={styles.input} {...field("description")} required maxLength={2500} rows={4} /></label>
      <div className={styles.pair}>
        <ImageField photo={{ label: "Business logo", key: "logo", url: initial.logo, required: true }} onChoose={(entry) => file("logo", entry)} />
        <ImageField photo={{ label: "Cover image (optional)", key: "cover", url: initial.cover }} onChoose={(entry) => file("cover", entry)} />
      </div>
    </>;
    if (step === 2) return <div className={styles.label}>
      <label htmlFor="onboarding-venue">Public business address</label>
      <LocationPicker id="onboarding-venue" name="address" mode="place" value={address} className={styles.input}
        placeholder="Search for the venue or street address"
        onChange={(next) => { setAddress(next); setVenueReceipt(""); setCredit(undefined); }}
        onSelect={(venue) => { setAddress(venue.address); setVenueReceipt(venue.receipt ?? ""); setCredit(venue.credit); }} />
      <input name="venueReceipt" type="hidden" value={venueReceipt} />
      <span className={styles.muted}>Select a full address to confirm the public map location.</span>
      <LocationAttribution credit={credit} />
    </div>;
    return <>
      <label className={styles.label}>Public contact email<input className={styles.input} type="email" {...field("publicEmail")} required maxLength={120} autoComplete="off" />
        <span className={styles.muted}>This address appears on the Business Profile.</span>
      </label>
      <label className={styles.label}>Website or booking link (optional)<input className={styles.input} type="url" {...field("website")} maxLength={2048} /></label>
      <label className={styles.toggle}><input name="emailUpdates" value="yes" type="checkbox" />
        <span><strong>Business email updates</strong><br /><small>Save your preference for updates about this business.</small></span>
      </label>
    </>;
  }}</StepForm>;
}
