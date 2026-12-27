"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { CalendarDays, Check, Flag, ImagePlus, MapPin, Users } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { formatPlanDate, planCoverError, planDateTime, planSteps, validatePlanForm, type PlanFormErrors, type PlanFormState, type PlanFormValues } from "@/lib/plans";
import type { CreateCommunity } from "@/lib/create-content";
import type { DraftStatus } from "@/components/create/draft-guard";
import { cityForVenue, type Coordinates, type MapVenue } from "@/lib/discover";
import { LocationAttribution, LocationPicker } from "@/components/location/location-picker";
import type { LocationSuggestion } from "@/lib/location";
import { InterestPicker } from "@/components/now/interest-picker";
import type { CatalogInterest } from "@/lib/now-mode";
import { PlanCover } from "./plan-media";
import styles from "./plans.module.css";

const PublicLocationPicker = dynamic(() => import("@/components/explore/public-location-picker"), {
  ssr: false, loading: () => <p role="status">Loading venue map…</p>,
});

export type PlanFormProps = {
  action: (state: PlanFormState, form: FormData) => Promise<PlanFormState>;
  initial: PlanFormValues;
  categories: { id: string; name: string; slug: string }[];
  communities: { id: string; name: string }[];
  pinAvailable?: boolean;
  interestOptions?: CatalogInterest[];
  initialInterests?: string[];
  linkedBusiness?: { kind: "event" | "venue"; id: string; title: string };
  edit?: { imageUrl: string | null; count: number; visibility: string; canUpload: boolean };
  back: string;
  communityContext?: CreateCommunity | null;
  wizardStep?: number;
  onStepChange?: (step: number) => void;
  onStatusChange?: (status: DraftStatus) => void;
  onExit?: () => void;
};

function Field({ label, field, error, children }: {
  label: string; field: string; error?: string; children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={field}>{label}</label>
      {children}
      {error && <small id={`${field}-error`} className={styles.fieldError}>{error}</small>}
    </div>
  );
}

export function PlanForm({ action, initial, categories, communities, pinAvailable, interestOptions, initialInterests = [], linkedBusiness, edit, back, communityContext, wizardStep, onStepChange, onStatusChange, onExit }: PlanFormProps) {
  const [values, setValues] = useState(initial);
  const [interests, setInterests] = useState(initialInterests);
  const [localStep, setLocalStep] = useState(0);
  const step = wizardStep ?? localStep;
  const setStep = onStepChange ?? setLocalStep;
  const [localErrors, setLocalErrors] = useState<PlanFormErrors>({});
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [venueChoice, setVenueChoice] = useState<LocationSuggestion | null>(null);
  const [countryCode, setCountryCode] = useState(cityForVenue(initial.city, initial.country) ? "rs" : "");
  const confirm = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const confirmed = useRef(false);
  const submitted = useRef(false);
  const [attempted, setAttempted] = useState<string | null>(null);
  const draftVersion = JSON.stringify([values, image?.url, interests]);
  const confirmTitle = useId();
  const linkedBusinessNote = linkedBusiness && <p className={styles.muted}>Linked business {linkedBusiness.kind} · {linkedBusiness.title}</p>;
  const category = categories.find(({ id }) => id === values.categoryId);
  const community = communityContext ?? communities.find(({ id }) => id === values.communityId);
  const start = planDateTime(values.day, values.time);
  const before = planDateTime(initial.day, initial.time);
  const dateChanges = values.day !== initial.day || values.time !== initial.time;
  const venueChanges = values.venue !== initial.venue || values.city !== initial.city || values.country !== initial.country
    || values.publicPin !== initial.publicPin || Boolean(values.shareProviderPoint);
  const capacityChanges = values.capacity !== initial.capacity;
  const materialChange = dateChanges || venueChanges || capacityChanges;
  const coverAllowed = edit ? edit.canUpload : values.audience === "public" && communityContext?.visibility !== "PRIVATE";
  const mapCity = pinAvailable && coverAllowed ? cityForVenue(values.city, values.country) : undefined;
  const imageUrl = coverAllowed ? image?.url || edit?.imageUrl : edit?.imageUrl;
  const visibility = edit?.visibility ?? (values.audience === "community"
    ? community?.name || "Private community"
    : values.audience === "followers" ? "Followers & friends" : "Public");

  const [state, submit, pending] = useActionState(async (previous: PlanFormState) => {
    const payload = new FormData();
    for (const [key, value] of Object.entries(values)) if (value !== undefined) payload.set(key, value);
    if (image && coverAllowed) payload.set("image", image.file);
    if (linkedBusiness) payload.set(linkedBusiness.kind === "event" ? "businessEventId" : "businessVenueId", linkedBusiness.id);
    if (interestOptions) {
      payload.set("plan_interest_fields", "yes");
      interests.forEach((id) => payload.append("plan_interest", id));
    }
    try {
      return await action(previous, payload);
    } finally {
      submitted.current = false;
    }
  }, {});

  const dirty = Boolean(image) || interests.join() !== initialInterests.join() || (Object.keys(initial) as (keyof PlanFormValues)[]).some((key) => values[key] !== initial[key]);
  useEffect(() => {
    onStatusChange?.({ dirty, pending });
  }, [dirty, onStatusChange, pending]);

  useEffect(() => {
    if (!image) return;
    return () => URL.revokeObjectURL(image.url);
  }, [image]);

  useEffect(() => {
    if (step > 0) stepHeading.current?.focus();
  }, [step]);

  const feedback = attempted === draftVersion ? state : undefined;
  const errors = { ...feedback?.errors, ...localErrors };
  function update<K extends keyof PlanFormValues>(key: K, value: PlanFormValues[K]) {
    const resetPin = key === "venue" || key === "city" || key === "country" || (key === "audience" && value !== "public");
    if (resetPin) setVenueChoice(null);
    setValues((previous) => ({
      ...previous, [key]: value,
      ...(resetPin && { publicPin: "", shareProviderPoint: "" }),
      ...(key === "venue" && { venueReceipt: "" }),
      ...(key === "city" && { cityReceipt: "", country: "", venueReceipt: "" }),
    }));
    setLocalErrors((previous) => ({ ...previous, [key]: undefined }));
  }

  function pickPoint(point: Coordinates, venue?: MapVenue) {
    setVenueChoice(null);
    setValues((previous) => ({ ...previous, venue: venue?.name ?? previous.venue,
      ...(venue && { venueReceipt: "" }),
      shareProviderPoint: "", publicPin: `${point.longitude.toFixed(6)},${point.latitude.toFixed(6)}` }));
  }

  function editable(key: keyof PlanFormValues) {
    return {
      id: key, name: key, value: values[key],
      "aria-invalid": Boolean(errors[key]),
      "aria-describedby": errors[key] ? `${key}-error` : undefined,
    };
  }

  function next() {
    const result = validatePlanForm(values, new Date(), step);
    setLocalErrors(result.errors);
    if (!Object.keys(result.errors).length) setStep(step + 1);
  }

  function beforeSubmit(event: FormEvent<HTMLFormElement>) {
    if (submitted.current || pending) {
      event.preventDefault();
      return;
    }
    if (!edit && step < 3) {
      event.preventDefault();
      next();
      return;
    }

    const result = validatePlanForm(values, new Date(), undefined, Boolean(edit));
    const foundErrors = { ...result.errors };
    if (edit && values.capacity && Number(values.capacity) < edit.count) {
      foundErrors.capacity = `At least ${edit.count} confirmed participants must fit.`;
    }
    setLocalErrors(foundErrors);
    if (Object.keys(foundErrors).length) {
      event.preventDefault();
      return;
    }
    if (edit && materialChange && !confirmed.current) {
      event.preventDefault();
      confirm.current?.showModal();
      return;
    }
    confirmed.current = false;
    submitted.current = true;
    setAttempted(draftVersion);
  }

  const basics = (
    <>
      <Field label="Plan name" field="title" error={errors.title}>
        <input {...editable("title")} onChange={(event) => update("title", event.target.value)} maxLength={140} placeholder="Name your plan" />
      </Field>
      <Field label="Category" field="categoryId" error={errors.categoryId}>
        <select {...editable("categoryId")} onChange={(event) => update("categoryId", event.target.value)}>
          <option value="">{edit ? "Uncategorized" : "Choose a category"}</option>
          {categories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </Field>
      {interestOptions && <details><summary>Plan interests (optional)</summary>
        <InterestPicker catalog={interestOptions} selected={interests} onChange={setInterests} limit={8} />
      </details>}
      <Field label="Description (optional)" field="description" error={errors.description}>
        <textarea {...editable("description")} onChange={(event) => update("description", event.target.value)} rows={3} maxLength={2000} placeholder="What should people know?" />
      </Field>
      <Field label="Cover photo (optional)" field="image" error={errors.image}>
        <PlanCover url={imageUrl} category={category?.slug} className={styles.uploadCover} />
        {coverAllowed ? (
          <div className={styles.uploadActions}>
            <ImagePlus aria-hidden="true" />
            <input type="file" id="image" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const error = planCoverError(file, true);
              setLocalErrors((previous) => ({ ...previous, image: error ?? undefined }));
              if (!error) setImage({ file, url: URL.createObjectURL(file) });
              event.target.value = "";
            }} />
            {image && <button className={styles.textButton} type="button" onClick={() => setImage(null)}>Remove new photo</button>}
          </div>
        ) : <p className={styles.muted}>Restricted plans use category artwork.</p>}
      </Field>
    </>
  );

  const when = (
    <>
      <div className={styles.inputPair}>
        <Field label="Date" field="day">
          <input type="date" {...editable("day")} onChange={(event) => update("day", event.target.value)} />
        </Field>
        <Field label="Start time" field="time" error={errors.time}>
          <input type="time" {...editable("time")} onChange={(event) => update("time", event.target.value)} />
        </Field>
      </div>
      <p className={styles.muted}>Times are shown in Belgrade time.</p>
      <Field label="Venue or meeting point" field="venue" error={errors.venue}>
        <LocationPicker id="venue" mode="place" value={values.venue} city={values.city} countryCode={countryCode}
          placeholder="Search venues or enter a meeting point" invalid={Boolean(errors.venue)}
          onChange={(value) => update("venue", value)} onSelect={(item) => {
            setVenueChoice(item);
            setCountryCode(item.countryCode);
            setValues((previous) => ({ ...previous, venue: item.address, city: item.city, country: item.country,
              cityReceipt: item.receipt ?? "", venueReceipt: item.receipt ?? "", publicPin: "", shareProviderPoint: "" }));
            setLocalErrors({});
          }} />
      </Field>
      <div className={styles.inputPair}>
        <Field label="City" field="city" error={errors.city}>
          <LocationPicker id="city" mode="city" value={values.city} placeholder="Search cities" invalid={Boolean(errors.city)}
            onChange={(value) => { setCountryCode(""); update("city", value); }}
            onSelect={(item) => {
              setCountryCode(item.countryCode);
              setVenueChoice(null);
              setValues((previous) => ({ ...previous, city: item.city, country: item.country, cityReceipt: item.receipt ?? "",
                publicPin: "", venueReceipt: "", shareProviderPoint: "" }));
              setLocalErrors({});
            }} />
        </Field>
        {values.country && <div className={styles.locationPreview}><span><strong>Country</strong><br />{values.country}</span></div>}
      </div>
      {venueChoice?.source === "geoapify" && <LocationAttribution credit={venueChoice.credit} />}
      {pinAvailable && coverAllowed && venueChoice?.point && <label className={styles.factsLine}>
        <input type="checkbox" style={{ width: "auto" }} checked={values.shareProviderPoint === "yes"} onChange={(event) => {
          setValues((previous) => ({ ...previous, shareProviderPoint: event.target.checked ? "yes" : "", publicPin: "" }));
        }} /> Share this public meeting point on Discover
      </label>}
      {errors.publicPin && <p className={styles.fieldError} role="alert">{errors.publicPin}</p>}
      {mapCity && <div className={styles.field}>
        <p className={styles.muted}>Optional public map pin. Choose a public venue or meeting place.</p>
        <div className={styles.uploadActions}>
          <button type="button" className={styles.secondary} aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>{showMap ? "Hide venue map" : "Choose map location"}</button>
          {values.publicPin && <button type="button" className={styles.textButton} onClick={() => update("publicPin", "")}>Remove map pin</button>}
        </div>
        {values.publicPin && <p className={styles.muted}>Public meeting point selected.</p>}
        {showMap && <PublicLocationPicker key={mapCity.id} city={mapCity} pin={values.publicPin ?? ""}
          onPick={pickPoint} onVenue={(venue) => pickPoint(venue.point, venue)} />}
      </div>}
    </>
  );

  const people = (
    <>
      <Field label="Maximum participants" field="capacity" error={errors.capacity}>
        <input type="number" min={edit?.count ?? 1} max={9999} step={1} {...editable("capacity")} onChange={(event) => update("capacity", event.target.value)} />
        <p className={styles.muted}>{edit ? `${edit.count} confirmed, including you as host.` : "Your spot as host is included."}</p>
      </Field>
      {edit ? <p className={styles.locationPreview}><Users aria-hidden="true" /><span><strong>Visibility</strong><br />{visibility}</span></p> : (
        <>
          {communityContext?.visibility === "PRIVATE" ? <p className={styles.locationPreview}><Users aria-hidden="true" /><span><strong>Audience</strong><br />Members of {communityContext.name}</span></p> : <Field label="Who can see and join?" field="audience" error={errors.audience}>
            <select {...editable("audience")} onChange={(event) => {
              const audience = event.target.value as PlanFormValues["audience"];
              update("audience", audience);
              if (audience !== "community" && !communityContext) update("communityId", "");
            }}>
              <option value="public">Public</option>
              <option value="followers">Followers & friends</option>
              {!communityContext && communities.length > 0 && <option value="community">Private community members</option>}
            </select>
          </Field>}
          {!communityContext && values.audience === "community" && <Field label="Community" field="communityId" error={errors.communityId}>
            <select {...editable("communityId")} onChange={(event) => update("communityId", event.target.value)}>
              <option value="">Choose a private community</option>
              {communities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </Field>}
          {values.audience !== "public" && image && <p className={styles.muted}>Your uploaded cover will be replaced with category artwork for this audience.</p>}
          <p className={styles.muted}>Eligible people can join while spots are available.</p>
        </>
      )}
    </>
  );

  const preview = (
    <div className={styles.previewCard}>
      <PlanCover url={imageUrl} category={category?.slug} />
      <div>
        <h2>{values.title || "Your plan"}</h2>
        {category && <p className={styles.factsLine}><Flag aria-hidden="true" />{category.name}</p>}
        {values.description && <p className={styles.description}>{values.description}</p>}
      </div>
    </div>
  );

  const place = (
    <div className={styles.locationPreview}>
      <MapPin aria-hidden="true" />
      <div><strong>{values.venue || "Venue preview"}</strong>
        <p className={styles.muted}>{[values.city, values.country].filter(Boolean).join(", ") || "Add a city and meeting point."}</p>
        {(values.publicPin || values.shareProviderPoint) && <p className={styles.muted}>Public map pin selected</p>}
      </div>
    </div>
  );

  const changes = (
    <div className={styles.panel}>
      <h2>Changes</h2>
      {dateChanges && <p>{before ? formatPlanDate(before) : "Current time"} → <strong>{start ? formatPlanDate(start) : "Choose a time"}</strong></p>}
      {venueChanges && place}
      {capacityChanges && <p>Capacity <strong>{initial.capacity || "Unlimited"} → {values.capacity || "Unlimited"}</strong></p>}
      {!materialChange && <p className={styles.muted}>Time, venue and capacity changes appear here.</p>}
      {materialChange && <p className={styles.muted}>Contact participants separately about changes to the plan.</p>}
    </div>
  );

  return (
    <form className={styles.planForm} action={submit} onSubmit={beforeSubmit} ref={form} noValidate>
      {!edit && (
        <ol className={styles.steps} aria-label="Create plan progress">
          {planSteps.map((label, index) => (
            <li key={label} data-active={index === step} data-done={index < step} aria-current={index === step ? "step" : undefined}>
              <span>{index < step ? <Check aria-hidden="true" /> : index + 1}</span>{label}
            </li>
          ))}
        </ol>
      )}
      {edit ? (
        <div className={styles.sideGrid}>
          <div className={styles.stack}>
            <section className={styles.panel}><h2>Basics</h2>{basics}</section>
            <section className={styles.panel}><h2>When & where</h2>{when}</section>
            <section className={styles.panel}><h2>People</h2>{people}</section>
          </div>
          <aside>{changes}</aside>
        </div>
      ) : step < 3 ? (
        <section className={`${styles.panel} ${styles.sideGrid} ${styles.wizardPanel}`}>
          <div className={styles.stack}>
            <h2 tabIndex={-1} ref={stepHeading}>{planSteps[step]}</h2>
            {[basics, when, people][step]}
          </div>
          <aside>{step === 1 ? place : preview}</aside>
        </section>
      ) : (
        <section className={styles.sideGrid}>
          <div className={styles.panel}>
            <h2 tabIndex={-1} ref={stepHeading}>Review plan</h2>
            {linkedBusinessNote}
            <div className={styles.reviewRow}><div><strong>Basics</strong><p>{values.title} · {category?.name}</p>
              {interests.length > 0 && <p>{interestOptions?.filter((item) => interests.includes(item.id)).map((item) => item.name).join(", ")}</p>}
            </div><button type="button" className={styles.textButton} onClick={() => setStep(0)}>Edit basics</button></div>
            <div className={styles.reviewRow}><div><strong>When & where</strong><p className={styles.factsLine}><CalendarDays aria-hidden="true" />{start && formatPlanDate(start)}</p><p className={styles.factsLine}><MapPin aria-hidden="true" />{values.venue} · {values.city}</p>{values.publicPin && <p className={styles.muted}>Public map pin selected</p>}</div><button type="button" className={styles.textButton} onClick={() => setStep(1)}>Edit time and place</button></div>
            <div className={styles.reviewRow}><div><strong>People</strong><p>{values.capacity} spots including the host · {visibility}</p></div><button type="button" className={styles.textButton} onClick={() => setStep(2)}>Edit people</button></div>
          </div>
          <aside>{preview}</aside>
        </section>
      )}
      {(feedback?.message || (step === 3 && Object.values(errors).some(Boolean))) && (
        <div className={styles.errorBox} role="alert">
          {feedback?.message || "Check your plan before publishing."}
          {step === 3 && Object.entries(errors).filter(([, value]) => value).map(([field, value]) => <p key={field}>{value}</p>)}
        </div>
      )}
      <div className={styles.formFooter}>
        {!edit && step > 0
          ? <button type="button" className={styles.secondary} onClick={() => setStep(step - 1)} disabled={pending}>Back</button>
          : onExit ? <button type="button" className={styles.secondary} onClick={onExit} disabled={pending}>{edit ? "Cancel" : "Back"}</button>
          : <Link href={back} className={styles.secondary}>{edit ? "Cancel" : "Back"}</Link>}
        {!edit && step < 3
          ? <button type="button" className={styles.primary} onClick={next}>Next</button>
          : <button type="submit" className={styles.primary} disabled={pending}>{pending ? "Saving…" : edit ? "Save changes" : "Publish plan"}</button>}
      </div>
      {edit && (
        <dialog className={styles.dialog} ref={confirm} aria-labelledby={confirmTitle}>
          <h2 id={confirmTitle}>Update this plan?</h2>
          {changes}
          <div className={styles.dialogActions}>
            <button className={styles.secondary} type="button" onClick={() => confirm.current?.close()}>Keep editing</button>
            <button className={styles.primary} type="button" onClick={() => {
              confirmed.current = true;
              confirm.current?.close();
              form.current?.requestSubmit();
            }}>Save changes</button>
          </div>
        </dialog>
      )}
    </form>
  );
}
