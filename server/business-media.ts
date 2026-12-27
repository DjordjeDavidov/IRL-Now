import "server-only";

import { getImageUploadError } from "@/lib/image-upload";
import { businessProfilePhotoError } from "@/lib/business-profile-media";
import { uploadImage } from "@/server/storage";

export async function uploadBusinessPhoto(entry: FormDataEntryValue | null, mediaId: string, kind: "avatar" | "cover" | "post", profilePhoto = false) {
  if (!(entry instanceof File) || !entry.size) return undefined;
  if (getImageUploadError(entry) || !/^image\/(avif|jpeg|png|webp)$/.test(entry.type)) throw new Error("Invalid image.");
  const { url, path } = await uploadImage({ file: entry, userId: mediaId, kind, publicOnly: profilePhoto || kind === "post" });
  return { url, path };
}

export async function uploadBusinessProfilePhotos(form: FormData, mediaId: string) {
  const entries = [form.get("logo"), form.get("cover")] as const;
  for (const entry of entries) {
    if (entry === null || (entry instanceof File && entry.size === 0 && !entry.name)) continue;
    if (!(entry instanceof File) || businessProfilePhotoError(entry)) throw new Error("Invalid business profile image.");
  }
  const [logo, cover] = await Promise.all([
    uploadBusinessPhoto(entries[0], mediaId, "avatar", true),
    uploadBusinessPhoto(entries[1], mediaId, "cover", true),
  ]);
  return { logo, cover };
}
