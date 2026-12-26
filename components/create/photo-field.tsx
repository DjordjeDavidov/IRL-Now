"use client";

import { Crop, ImagePlus, Images, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { getImageUploadError } from "@/lib/image-upload";
import styles from "./create.module.css";
import planStyles from "@/components/plans/plans.module.css";

type Photo = { file: File; url: string };
type Aspect = "original" | "1:1" | "4:5" | "16:9";
const ratios = { "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9 };

async function cropPhoto(photo: Photo, aspect: Aspect) {
  const image = new window.Image();
  image.src = photo.url;
  await image.decode();
  const ratio = aspect === "original" ? image.naturalWidth / image.naturalHeight : ratios[aspect];
  const width = Math.min(image.naturalWidth, image.naturalHeight * ratio);
  const height = width / ratio;
  const scale = Math.min(1, 1800 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Photo editing is unavailable in this browser.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", .88));
  if (!blob) throw new Error("Could not crop this photo.");
  return new File([blob], photo.file.name.replace(/\.[^.]+$/, "") + "-edited.jpg", { type: "image/jpeg" });
}

export function PhotoField({ photo, onPhoto, onWorking, serverError }: {
  photo: Photo | null;
  onPhoto: (photo: Photo | null) => void;
  onWorking: (busy: boolean) => void;
  serverError?: string;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const actions = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const [aspect, setAspect] = useState<Aspect>("original");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const actionsId = useId();
  const editorId = useId();

  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  function select(file?: File) {
    if (!file) return;
    const issue = ["image/jpeg", "image/png", "image/webp"].includes(file.type)
      ? getImageUploadError(file, { label: "Photo" })
      : "Choose a JPG, PNG, or WebP photo.";
    setError(issue ?? "");
    if (!issue) onPhoto({ file, url: URL.createObjectURL(file) });
  }

  async function apply() {
    if (!photo || busy) return;
    setBusy(true);
    onWorking(true);
    try {
      const file = await cropPhoto(photo, aspect);
      select(file);
      editor.current?.close();
    } catch {
      setError("Could not edit this photo. Try another file.");
    } finally {
      setBusy(false);
      onWorking(false);
    }
  }

  return (
    <div className={styles.media}>
      <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Select a photo" className="hidden" ref={picker} onChange={(event) => {
        select(event.target.files?.[0]);
        event.target.value = "";
      }} />
      <button type="button" className={`${styles.photo} ${photo ? styles.withPhoto : ""}`}
        aria-label={photo ? "Photo actions" : "Add photo"} aria-haspopup={photo ? "dialog" : undefined}
        onClick={() => photo ? actions.current?.showModal() : picker.current?.click()}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.url} alt="Selected photo" />
        ) : <span><ImagePlus aria-hidden="true" />Add photo</span>}
      </button>
      {(error || serverError) && <p className={planStyles.fieldError} role="alert">{error || serverError}</p>}
      <dialog className={`${planStyles.dialog} ${styles.photoDialog}`} ref={actions} aria-labelledby={actionsId}>
        <div className={styles.dialogHeading}><h2 id={actionsId}>Photo actions</h2><button type="button" className={planStyles.textButton} onClick={() => actions.current?.close()}>Close</button></div>
        <button type="button" onClick={() => { actions.current?.close(); setAspect("original"); editor.current?.showModal(); }}><Crop aria-hidden="true" />Crop & resize</button>
        <button type="button" onClick={() => { actions.current?.close(); picker.current?.click(); }}><Images aria-hidden="true" />Choose another</button>
        <button type="button" className={styles.remove} onClick={() => { actions.current?.close(); onPhoto(null); setError(""); }}><Trash2 aria-hidden="true" />Remove photo</button>
      </dialog>
      <dialog className={planStyles.dialog} ref={editor} aria-labelledby={editorId}>
        <h2 id={editorId}>Crop & resize</h2>
        {photo && <div className={styles.cropPreview} style={aspect === "original" ? undefined : { aspectRatio: ratios[aspect] }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Crop preview" />
        </div>}
        <label className={styles.field}>Aspect ratio<select value={aspect} onChange={(event) => setAspect(event.target.value as Aspect)}>
          <option value="original">Original</option><option value="1:1">Square</option><option value="4:5">Portrait</option><option value="16:9">Wide</option>
        </select></label>
        {error && <p role="alert" className={planStyles.fieldError}>{error}</p>}
        <div className={planStyles.dialogActions}>
          <button type="button" className={planStyles.secondary} onClick={() => editor.current?.close()} disabled={busy}>Cancel</button>
          <button type="button" className={planStyles.primary} onClick={() => void apply()} disabled={busy}>{busy ? "Preparing…" : "Apply"}</button>
        </div>
      </dialog>
    </div>
  );
}
