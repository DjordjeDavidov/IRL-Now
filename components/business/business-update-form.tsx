"use client";

import { useActionState, useState } from "react";
import { deleteBusinessUpdate, saveBusinessUpdate } from "@/actions/business-updates";
import { PhotoField } from "@/components/create/photo-field";
import type { BusinessUpdateCardData } from "@/server/business-updates";
import type { FormState } from "@/lib/validation";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/moments/moments.module.css";

export function BusinessUpdateForm({ business, events, update }: {
  business: string; events: { id: string; title: string }[]; update?: BusinessUpdateCardData;
}) {
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [working, setWorking] = useState(false);
  const [content, setContent] = useState(update?.content ?? "");
  const [state, submit, pending] = useActionState(async (previous: FormState, form: FormData) => {
    if (photo) form.set("image", photo.file);
    const result = await saveBusinessUpdate(business, update?.id ?? null, previous, form);
    if (result.success) { setPhoto(null); if (!update) setContent(""); }
    return result;
  }, { message: "" });
  const [deleted, remove, deleting] = useActionState(async (previous: FormState) => update && window.confirm("Delete this business update?")
    ? deleteBusinessUpdate(business, update.id, previous) : previous, { message: "" });
  return <div className={styles.fields}>
    <form action={submit} className={styles.fields}>
      <label>Update<textarea name="content" value={content} maxLength={1000} rows={3} onChange={(event) => setContent(event.target.value)} /></label>
      <label>Linked event (optional)<select name="eventId" defaultValue={update?.event?.id ?? ""}>
        <option value="">No linked event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
      </select></label>
      <label><span><input type="checkbox" name="showVenue" value="yes" defaultChecked={update?.show_venue} /> Include public business address</span></label>
      {update?.image && <label><span><input type="checkbox" name="removePhoto" value="yes" /> Remove current photo</span></label>}
      <PhotoField photo={photo} onPhoto={setPhoto} onWorking={setWorking} />
      <button type="submit" className={buttons.primary} disabled={pending || working}>{pending ? "Saving…" : update ? "Save update" : "Publish update"}</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
    {update && <form action={remove}><button className={buttons.dangerOutline} disabled={deleting}>Delete update</button>
      {deleted.message && <p role={deleted.success ? "status" : "alert"}>{deleted.message}</p>}</form>}
  </div>;
}
