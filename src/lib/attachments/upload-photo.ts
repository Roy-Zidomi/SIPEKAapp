import { mutateApi } from "@/lib/http/client";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export const maxPhotoBytes = 2_000_000;
export const maxPhotos = 3;

export class PhotoTooLargeError extends Error {}

async function drawJpeg(file: File, longEdge: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  // JPEG has no transparency; a white ground keeps transparent PNGs readable.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Encode failed"))), "image/jpeg", quality));
}

/**
 * Phone cameras often take photos over the 2 MB limit, or in formats the server
 * does not accept. Those are redrawn as a smaller JPEG in the browser, which
 * also drops the photo's location data. Throws when the browser cannot read it.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (file.size <= maxPhotoBytes && photoTypes.includes(file.type)) return file;
  const name = `${file.name.replace(/\.[^.]*$/, "") || "foto"}.jpg`;
  for (const [edge, quality] of [[2048, 0.85], [1600, 0.8], [1280, 0.72], [1024, 0.6]] as const) {
    const blob = await drawJpeg(file, edge, quality);
    if (blob.size <= maxPhotoBytes) return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
  }
  throw new PhotoTooLargeError();
}

/** Uploads one photo through a signed URL and returns the validated attachment id. */
export async function uploadPhoto(file: File, purpose: "REPORT" | "WORK_LOG" | "RESOLUTION" | "LOAN_RETURN", options: { ticketId?: string; failure?: string } = {}) {
  const intent = await mutateApi<{
    attachment: { id: string; bucket: string };
    upload: { path: string; token: string };
  }>("/api/v1/attachments/upload-intents", {
    purpose, mime_type: file.type, size_bytes: file.size, ticket_id: options.ticketId ?? null,
  });
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.storage
    .from(intent.attachment.bucket)
    .uploadToSignedUrl(intent.upload.path, intent.upload.token, file, { contentType: file.type });
  if (error) throw new Error(options.failure ?? "Foto gagal diunggah. Coba kembali.");
  await mutateApi(`/api/v1/attachments/${intent.attachment.id}/complete`, {});
  return intent.attachment.id;
}
