"use client";

import { ImagePlus, SendHorizonal } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { chatPhotoLimit, chatPhotoTypes, maxChatMessageLength, normalizeSharedPlanLink } from "@/lib/chat";
import type { Message } from "./message-list";
import styles from "./chat.module.css";

type Result = { ok: true } | { ok: false; message: string };

export function MessageComposer({ onSubmit, placeholder, disabled, allowAttachments, replyTarget, onCancelReply }: {
  onSubmit: (payload: FormData) => Promise<Result>; placeholder: string; disabled?: boolean; allowAttachments?: boolean;
  replyTarget?: Message | null; onCancelReply?: () => void;
}) {
  const [value, setValue] = useState("");
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const attempt = useRef<{ id: string; text: string; file?: File; reply?: string }>(null);
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const url = image?.url;

  useEffect(() => { if (url) return () => URL.revokeObjectURL(url); }, [url]);

  function removeImage() {
    setImage(undefined);
    if (fileInput.current) fileInput.current.value = "";
    setError("");
    setRetry(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = normalizeSharedPlanLink(value.trim(), window.location.origin);
    const file = image?.file;
    const reply = replyTarget?.id;
    if ((!text && !file) || busy.current || disabled) return;
    const previous = attempt.current;
    const id = previous && previous.text === text && previous.file === file && previous.reply === reply ? previous.id : crypto.randomUUID();
    attempt.current = { id, text, file, reply };
    const form = new FormData();
    form.set("messageId", id);
    form.set("message", text);
    if (file) form.set("image", file);
    if (reply) form.set("replyToMessageId", reply);
    busy.current = true;
    setSubmitting(true);
    setError("");
    try {
      const result = await onSubmit(form);
      if (!result.ok) {
        setError(result.message);
        setRetry(true);
        return;
      }
      attempt.current = null;
      setValue("");
      removeImage();
    } catch {
      setError("Could not confirm delivery. Retry to check or send the same message.");
      setRetry(true);
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  return <form className={styles.composer} onSubmit={submit}>
    {replyTarget && <div className={styles.draftRow}>
      <span>Replying to {replyTarget.senderName} · {replyTarget.text || "Image attachment"}</span>
      <button type="button" onClick={onCancelReply} disabled={submitting}>Cancel reply</button>
    </div>}
    {image && <div className={styles.draftRow}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Object URLs only. */}
      <img src={image.url} alt="Attachment preview" /><span>{image.file.name}</span>
      <button type="button" onClick={removeImage} disabled={submitting}>Remove</button>
    </div>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.composeRow}>
      {allowAttachments && <>
        <input hidden type="file" accept={chatPhotoTypes} ref={fileInput} disabled={submitting || disabled} onChange={(event) => {
          const next = event.currentTarget.files?.[0];
          if (!next) return;
          if (!chatPhotoTypes.split(",").includes(next.type) || next.size > chatPhotoLimit || !next.size) {
            event.currentTarget.value = "";
            setError("Choose a JPEG, PNG, or WebP image up to 4 MB.");
            return;
          }
          setRetry(false);
          setError("");
          setImage({ file: next, url: URL.createObjectURL(next) });
        }} />
        <button type="button" className={styles.icon} aria-label="Attach image" onClick={() => fileInput.current?.click()} disabled={submitting || disabled}><ImagePlus aria-hidden /></button>
      </>}
      <textarea aria-label="Message" placeholder={placeholder} rows={1} value={value} maxLength={maxChatMessageLength} disabled={submitting || disabled}
        onChange={(event) => { setValue(event.target.value); setError(""); setRetry(false); }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }} />
      <button className={styles.send} aria-label={retry ? "Retry send" : "Send message"} disabled={submitting || disabled || (!value.trim() && !image)} type="submit">
        {submitting ? "Sending…" : retry ? "Retry" : <SendHorizonal aria-hidden />}
      </button>
    </div>
  </form>;
}
