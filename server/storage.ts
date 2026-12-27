import "server-only";

import { randomUUID } from "node:crypto";
import { createAdminSupabaseClient } from "@/lib/supabase";

type UploadKind = "avatar" | "cover" | "post" | "community";

function sanitizeFileName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9.-]+/g, "-");
}

export async function uploadImage({
  file,
  userId,
  kind,
  publicOnly = false,
}: {
  file: File;
  userId: string;
  kind: UploadKind;
  publicOnly?: boolean;
}) {
  const client = createAdminSupabaseClient();
  const { data: buckets, error: bucketError } = await client.storage.listBuckets();

  if (bucketError || !buckets || buckets.length === 0) {
    throw new Error("No Supabase Storage bucket is available for uploads.");
  }

  const preferredNames =
    kind === "avatar"
      ? ["avatar", "avatars", "profile", "profiles", "media", "uploads", "images"]
      : kind === "cover"
        ? ["cover", "covers", "banner", "banners", "profile", "profiles", "media", "uploads", "images"]
      : kind === "community"
        ? ["community", "communities", "media", "uploads", "images"]
      : ["posts", "post", "media", "uploads", "images"];

  const eligible = publicOnly ? buckets.filter((item) => item.public) : buckets;
  const bucket = publicOnly
    ? preferredNames.map((name) => eligible.find((item) => item.name === name)).find(Boolean)
    : eligible.find((item) => preferredNames.some((keyword) => item.name.includes(keyword))) ?? eligible[0];
  if (!bucket) throw new Error("No suitable public Storage bucket is configured for this image.");

  const path = `${kind}/${userId}/${publicOnly ? randomUUID() : Date.now()}-${sanitizeFileName(file.name || `${kind}.jpg`)}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error } = await client.storage.from(bucket.name).upload(path, bytes, {
    contentType: file.type || "application/octet-stream",
    upsert: !publicOnly,
  });

  if (error) {
    throw new Error(error.message);
  }

  const {
    data: { publicUrl },
  } = client.storage.from(bucket.name).getPublicUrl(path);

  return {
    bucket: bucket.name,
    path,
    url: publicUrl,
  };
}
