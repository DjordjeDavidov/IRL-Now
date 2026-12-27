"use client";

import { useActionState, useEffect, useState } from "react";
import { useDraftGuard } from "@/components/create/draft-guard";
import { CityFields } from "@/components/location/location-picker";
import { InterestPicker } from "@/components/now/interest-picker";
import { PlanHeading } from "@/components/plans/plan-shell-heading";
import buttons from "@/components/plans/plans.module.css";
import type { FormState } from "@/lib/validation";
import type { toEditProfileUser } from "@/lib/user-projections";
import type { CatalogInterest } from "@/lib/now-mode";
import { ProfileAvatar } from "./profile-avatar";
import styles from "./profile-sprint.module.css";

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

export function EditProfileForm({ action, user, interests, selected, favorites }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  user: ReturnType<typeof toEditProfileUser>; interests: CatalogInterest[]; selected: string[]; favorites?: string[];
}) {
  const [avatar, setAvatar] = useState<File>();
  const [banner, setBanner] = useState<File>();
  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState(user.profile?.full_name ?? "");
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.profile?.bio ?? "");
  const [state, submit, pending] = useActionState(action, { message: "" });
  const { discardDialog, leave } = useDraftGuard({ dirty, pending }, "/profile");
  return <div className={styles.page}>
    <PlanHeading title="Edit profile" back="/profile" />
    <form className={styles.form} onChange={() => setDirty(true)} action={(form) => {
      if (avatar) form.set("avatar", avatar);
      if (banner) form.set("banner", banner);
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
        <InterestPicker catalog={interests} name="interest_ids" initial={selected} favorites={favorites}
          suggestions={Boolean(favorites)} onChange={() => setDirty(true)} onFavoritesChange={() => setDirty(true)} />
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
