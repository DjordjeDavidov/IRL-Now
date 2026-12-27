import "server-only";

import { chatIdPattern } from "@/lib/chat";
import { createAdminSupabaseClient } from "@/lib/supabase";

const bucketName = () => process.env.IRL_PRIVATE_CHAT_MEDIA_BUCKET?.trim() || process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim();
const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
type MimeType = keyof typeof extensions;
const chatPhotoPath = (id: string, type: MimeType) => `private-chat/${id}.${extensions[type]}`;
export const chatPhotoHref = (id: string) => `/api/chats/media/${id}`;
export const hasChatMediaConfiguration = () => Boolean(bucketName());

export async function storeChatPhoto(id: string, file: File) {
  const bucket = bucketName();
  if (!bucket || !chatIdPattern.test(id) || !Object.hasOwn(extensions, file.type)) return null;
  const client = createAdminSupabaseClient();
  const { data, error } = await client.storage.getBucket(bucket);
  if (error || !data || data.public) return null;
  const path = chatPhotoPath(id, file.type as MimeType);
  const result = await client.storage.from(bucket).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true });
  return result.error ? null : { path, url: chatPhotoHref(id) };
}

export async function loadChatPhoto(id: string, path: string) {
  const bucket = bucketName();
  if (!bucket || !chatIdPattern.test(id)) return null;
  const type = (Object.keys(extensions) as MimeType[]).find((value) => chatPhotoPath(id, value) === path);
  if (!type) return null;
  const { data, error } = await createAdminSupabaseClient().storage.from(bucket).download(path);
  return data && !error ? { photo: data, type } : null;
}
