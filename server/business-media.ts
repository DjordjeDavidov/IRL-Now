import "server-only";

import { getImageUploadError } from "@/lib/image-upload";
import { uploadImage } from "@/server/storage";

export async function uploadBusinessPhoto(entry: FormDataEntryValue | null, mediaId: string, kind: "avatar" | "cover" | "post") {
  if (!(entry instanceof File) || !entry.size) return undefined;
  if (getImageUploadError(entry) || !/^image\/(avif|jpeg|png|webp)$/.test(entry.type)) throw new Error("Invalid image.");
  const { url, path } = await uploadImage({ file: entry, userId: mediaId, kind });
  return { url, path };
}
