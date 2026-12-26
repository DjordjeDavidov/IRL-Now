import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase";
import { activityIdPattern } from "@/server/plan-queries";

const imageTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type PhotoMime = keyof typeof imageTypes;

export function supportedPostPhoto(type: string): type is PhotoMime {
  return Object.hasOwn(imageTypes, type);
}

const privatePhotoPath = (id: string, type: PhotoMime) => `private-posts/${id}.${imageTypes[type]}`;

export async function uploadPrivatePostPhoto(id: string, file: File) {
  const bucket = process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim();
  if (!bucket || !activityIdPattern.test(id) || !supportedPostPhoto(file.type)) return null;
  const client = createAdminSupabaseClient();
  const { data, error } = await client.storage.getBucket(bucket);
  if (error || !data || data.public) return null;

  const path = privatePhotoPath(id, file.type);
  const { error: uploadError } = await client.storage.from(bucket).upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) throw uploadError;
  return { path, url: `/api/posts/${id}/image` };
}

export async function readPrivatePostPhoto(id: string, path: string) {
  const bucket = process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim();
  if (!bucket || !activityIdPattern.test(id)) return null;
  const contentType = (Object.keys(imageTypes) as PhotoMime[]).find((type) => privatePhotoPath(id, type) === path);
  if (!contentType) return null;
  const { data, error } = await createAdminSupabaseClient().storage.from(bucket).download(path);
  return error || !data ? null : { body: data, contentType };
}
