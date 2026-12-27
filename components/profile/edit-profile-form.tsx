"use client";

import { useActionState, useEffect, useState } from "react";
import { useDraftGuard } from "@/components/create/draft-guard";
import { CityFields } from "@/components/location/location-picker";
import { PlanHeading } from "@/components/plans/plan-shell-heading";
import buttons from "@/components/plans/plans.module.css";
import type { FormState } from "@/lib/validation";
import type { toEditProfileUser } from "@/lib/user-projections";
import { ProfileAvatar } from "./profile-avatar";
import styles from "./profile-sprint.module.css";

const limit = 50;

function PhotoInput({ label, preview, name, file, onChoose }: {
  label: string; preview: string | null; name: string; file?: File; onChoose: (file?: File) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const inputPreview = requestAnimationFrame(() => setUrl(objectUrl));
    return () => { cancelAnimationFrame(inputPreview); URL.revokeObjectURL(objectUrl); };
  }, [file]);
  const image = file ? url : preview;
  return <label className={styles.field}>
    <span>{label}</span>
    {name === "avatar" ? <ProfileAvatar name="Profile" image={image} large /> : image && <span className={styles.cover}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Local preview and existing stored covers. */}
      <img src={image} alt="" />
    </span>}
    <input className={styles.input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => onChoose(event.target.files?.[0])} />
  </label>;
}

export function EditProfileForm({ action, user, interests, selected }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  user: ReturnType<typeof toEditProfileUser>; interests: { id: string; name: string }[]; selected: string[];
}) {
  const [avatar, setAvatar] = useState<File>();
  const [banner, setBanner] = useState<File>();
  const [dirty, setDirty] = useState(false);
  const [chosen, setChosen] = useState(selected);
  const [interestSearch, setInterestSearch] = useState("");
  const [name, setName] = useState(user.profile?.full_name ?? "");
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.profile?.bio ?? "");
  const [state, submit, pending] = useActionState(action, { message: "" });
  const { discardDialog, leave } = useDraftGuard({ dirty, pending }, "/profile");
  const filtered = interests.filter(({ name }) => name.toLowerCase().includes(interestSearch.trim().toLowerCase()));
  return <div className={styles.page}>
    <PlanHeading title="Edit profile" back="/profile" />
    <form className={styles.form} onChange={() => setDirty(true)} action={(form) => {
      if (avatar) form.set("avatar", avatar);
      if (banner) form.set("banner", banner);
      chosen.forEach((id) => form.append("interest_ids", id));
      submit(form);
    }}>
      <input name="edit_interests" value="yes" type="hidden" />
      <div className={styles.columns}>
        <section className={`${styles.panel} ${styles.stack}`}>
          <div className={styles.fieldPair}>
            <label className={styles.field}>Display name<input className={styles.input} name="full_name" required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(state.errors?.full_name)} />
              {state.errors?.full_name?.[0] && <span className={styles.error}>{state.errors.full_name[0]}</span>}
            </label>
            <label className={styles.field}>Username<input className={styles.input} name="username" required maxLength={30} value={username} onChange={(event) => setUsername(event.target.value)} aria-invalid={Boolean(state.errors?.username)} />
              {state.errors?.username?.[0] && <span className={styles.error}>{state.errors.username[0]}</span>}
            </label>
          </div>
          <label className={styles.field}>Bio<textarea className={styles.input} name="bio" maxLength={400} value={bio} onChange={(event) => setBio(event.target.value)} aria-invalid={Boolean(state.errors?.bio)} />
            {state.errors?.bio?.[0] && <span className={styles.error}>{state.errors.bio[0]}</span>}
          </label>
          <CityFields prefix="profile" initialCity={user.profile?.city} initialCountry={user.profile?.country}
            className={styles.input} error={state.errors?.city?.[0]} />
        </section>
        <section className={`${styles.panel} ${styles.stack}`}>
          <PhotoInput label="Profile photo" name="avatar" preview={user.profile?.avatar_url ?? null} file={avatar} onChoose={setAvatar} />
          <PhotoInput label="Cover photo" name="banner" preview={user.profile?.cover_url ?? null} file={banner} onChoose={setBanner} />
        </section>
      </div>
      <section className={styles.panel}>
        <h2>Interests</h2>
        <label className={styles.field}>Find an interest<input className={styles.input} type="search" value={interestSearch} onChange={(event) => {
          event.stopPropagation();
          setInterestSearch(event.target.value);
        }} /></label>
        <p className={styles.meta}>{chosen.length} selected</p>
        <fieldset className={styles.chips}>
          <legend className="sr-only">Choose your interests</legend>
          {filtered.map(({ id, name }) => <label key={id}>
            <input type="checkbox" checked={chosen.includes(id)} disabled={chosen.length >= limit && !chosen.includes(id)}
              onChange={(event) => setChosen(event.target.checked ? [...chosen, id] : chosen.filter((value) => value !== id))} />{name}
          </label>)}
        </fieldset>
        {!filtered.length && <p className={styles.meta}>No interests match.</p>}
        {state.errors?.interest_ids?.[0] && <p className={styles.error}>{state.errors.interest_ids[0]}</p>}
      </section>
      {state.message && <p role="alert" className={styles.error}>{state.message}</p>}
      <div className={styles.actions}>
        <button type="submit" disabled={pending} className={buttons.primary}>{pending ? "Saving…" : "Save changes"}</button>
        <button type="button" disabled={pending} className={buttons.secondary} onClick={() => leave("/profile")}>Cancel</button>
      </div>
    </form>
    {discardDialog}
  </div>;
}
