import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createAdminSupabaseClient } from "@/lib/supabase";
import { supportedPostPhoto } from "@/server/post-media";
import { activityIdPattern } from "@/server/plan-queries";

export async function cleanSocialPhoto(file: File) {
  if (!supportedPostPhoto(file.type) || !file.size || file.size > 8 * 1024 * 1024) return null;
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 30_000_000, failOn: "warning" });
    const metadata = await input.metadata();
    if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format) || (metadata.pages ?? 1) > 1 ||
      file.type !== `image/${metadata.format}`) return null;
    return await input.rotate().resize(1800, 1800, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch {
    return null;
  }
}

type PhotoKind = "moments" | "business-updates";
const bucketName = () => process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim();

function safePath(kind: PhotoKind, id: string, path: string) {
  const [prefix, owner, file, ...extra] = path.split("/");
  return prefix === kind && owner === id && activityIdPattern.test(id) && !extra.length &&
    Boolean(file?.endsWith(".webp") && activityIdPattern.test(file.slice(0, -5)));
}

export async function uploadSocialPhoto(kind: PhotoKind, id: string, bytes: Buffer) {
  const bucket = bucketName();
  if (!bucket || !activityIdPattern.test(id)) return null;
  const client = createAdminSupabaseClient();
  const { data, error } = await client.storage.getBucket(bucket);
  if (!data || error || data.public) return null;
  const path = `${kind}/${id}/${randomUUID()}.webp`;
  const result = await client.storage.from(bucket).upload(path, bytes, { contentType: "image/webp", upsert: false });
  return result.error ? null : path;
}

export async function readSocialPhoto(kind: PhotoKind, id: string, path: string) {
  const bucket = bucketName();
  if (!bucket || !safePath(kind, id, path)) return null;
  const { data, error } = await createAdminSupabaseClient().storage.from(bucket).download(path);
  return error ? null : data;
}

export async function removeSocialPhoto(kind: PhotoKind, id: string, path: string) {
  const bucket = bucketName();
  if (!bucket || !safePath(kind, id, path)) return;
  try {
    const { error } = await createAdminSupabaseClient().storage.from(bucket).remove([path]);
    if (error) console.warn("Social photo cleanup needs a Storage retry.", { kind, id });
  } catch {
    console.warn("Social photo cleanup needs a Storage retry.", { kind, id });
  }
}
