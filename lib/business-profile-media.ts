export const businessProfilePhotoTypes = "image/jpeg,image/png,image/webp,image/avif";
const uploadLimit = 2 * 1024 * 1024;
const inputLimit = 12 * 1024 * 1024;

export function businessProfilePhotoError(file: Pick<File, "type" | "size">, input = false) {
  if (!businessProfilePhotoTypes.split(",").includes(file.type) || file.size < 1) {
    return "Choose a JPEG, PNG, WebP or AVIF image.";
  }
  if (file.size > (input ? inputLimit : uploadLimit)) {
    return input ? "Choose an image under 12 MB." : "Choose a smaller image. The prepared image exceeds 2 MB.";
  }
  return null;
}

export async function prepareBusinessProfilePhotos(form: FormData) {
  for (const field of ["logo", "cover"] as const) {
    const photo = form.get(field);
    if (!(photo instanceof File) || (!photo.size && !photo.name)) continue;
    const error = businessProfilePhotoError(photo, true);
    if (error) throw new Error(error);
    if (photo.size <= uploadLimit) continue;

    const bitmap = await createImageBitmap(photo).catch(() => {
      throw new Error("This image could not be opened. Try a different file.");
    });
    try {
      const maxEdge = field === "logo" ? 1024 : 1920;
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not resize the image. Choose a smaller file.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const resized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
      if (!resized || businessProfilePhotoError(resized)) throw new Error("This image could not be reduced below 2 MB. Try a smaller file.");
      const extension = resized.type === "image/webp" ? "webp" : "png";
      form.set(field, new File([resized], `${field}.${extension}`, { type: resized.type }));
    } finally {
      bitmap.close();
    }
  }
}
