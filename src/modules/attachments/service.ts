import "server-only";

import sharp from "sharp";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bucket = "ticket-attachments";

type IntentInput = {
  purpose: "REPORT" | "WORK_LOG" | "RESOLUTION" | "LOAN_RETURN";
  mime_type: "image/jpeg" | "image/png" | "image/webp";
  size_bytes: number;
  ticket_id?: string | null;
};

type AttachmentRow = {
  id: string;
  uploaded_by: string;
  purpose: string;
  ticket_id: string | null;
  bucket: string;
  storage_key: string;
  mime_type: string;
  size_bytes: number;
  status: string;
  upload_expires_at: Date;
};

function extension(mime: IntentInput["mime_type"]) {
  return mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
}

export async function createUploadIntent(tx: TransactionSql, actor: Actor, input: IntentInput) {
  if (input.ticket_id) {
    const visible = await tx`select id from app.tickets where id = ${input.ticket_id} limit 1`;
    if (!visible[0]) throw new ApiError(404, "TICKET_NOT_FOUND", "Laporan tidak ditemukan.");
  }
  const settings = await tx<Array<{ storage_hard_limit_bytes: number; ticket_upload_limit_bytes: number }>>`
    select storage_hard_limit_bytes, ticket_upload_limit_bytes from app.service_settings where id = 1
  `;
  if (!settings[0]) throw new ApiError(503, "SERVICE_NOT_CONFIGURED", "Batas penyimpanan belum dikonfigurasi.");
  const storage = await tx<Array<{ used: number }>>`select app.current_storage_reserved()::bigint as used`;
  if (Number(storage[0].used) + input.size_bytes > Number(settings[0].storage_hard_limit_bytes)) {
    throw new ApiError(507, "STORAGE_LIMIT_REACHED", "Kapasitas lampiran sementara penuh.");
  }
  if (input.ticket_id) {
    const ticketTotal = await tx<Array<{ used: number }>>`
      select coalesce(sum(reserved_bytes), 0)::bigint as used from app.attachments
      where ticket_id = ${input.ticket_id} and status in ('VALIDATED', 'LINKED')
    `;
    if (Number(ticketTotal[0].used) + input.size_bytes > Number(settings[0].ticket_upload_limit_bytes)) {
      throw new ApiError(413, "TICKET_UPLOAD_LIMIT", "Total lampiran pada laporan melebihi 12 MB.");
    }
  }

  const id = crypto.randomUUID();
  const storageKey = `${actor.id}/${id}.${extension(input.mime_type)}`;
  const rows = await tx<Array<AttachmentRow>>`
    insert into app.attachments
      (id, uploaded_by, purpose, bucket, storage_key, mime_type, size_bytes, reserved_bytes, upload_expires_at)
    values
      (${id}, ${actor.id}, ${input.purpose}, ${bucket}, ${storageKey}, ${input.mime_type},
       ${input.size_bytes}, ${input.size_bytes}, clock_timestamp() + interval '2 hours')
    returning id, uploaded_by, purpose, ticket_id, bucket, storage_key, mime_type, size_bytes, status, upload_expires_at
  `;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(storageKey);
  if (error || !data) throw new ApiError(502, "STORAGE_UNAVAILABLE", "Penyimpanan lampiran tidak dapat dihubungi.");
  return {
    attachment: rows[0],
    upload: { signed_url: data.signedUrl, token: data.token, path: data.path },
  };
}

function validSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return bytes.length >= png.length && png.every((value, index) => bytes[index] === value);
  }
  return bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}

async function canDecodeImage(bytes: Uint8Array, mime: string): Promise<boolean> {
  try {
    const expected = mime === "image/jpeg" ? "jpeg" : mime === "image/png" ? "png" : "webp";
    const image = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 });
    const metadata = await image.metadata();
    if (metadata.format !== expected || !metadata.width || !metadata.height) return false;
    if (metadata.width > 8_000 || metadata.height > 8_000) return false;
    await image.clone().resize({ width: 2, height: 2, fit: "inside" }).toBuffer();
    return true;
  } catch {
    return false;
  }
}

export async function completeUpload(tx: TransactionSql, actor: Actor, attachmentId: string) {
  const rows = await tx<Array<AttachmentRow>>`
    select id, uploaded_by, purpose, ticket_id, bucket, storage_key, mime_type, size_bytes, status, upload_expires_at
    from app.attachments where id = ${attachmentId} and uploaded_by = ${actor.id} for update
  `;
  const attachment = rows[0];
  if (!attachment) throw new ApiError(404, "ATTACHMENT_NOT_FOUND", "Lampiran tidak ditemukan.");
  if (attachment.status === "VALIDATED" || attachment.status === "LINKED") return { ok: true as const, attachment };
  if (attachment.status !== "PENDING") throw new ApiError(409, "INVALID_ATTACHMENT_STATE", "Lampiran tidak dapat divalidasi.");
  if (new Date(attachment.upload_expires_at) < new Date()) {
    await tx`update app.attachments set status = 'EXPIRED', failure_reason = 'Upload intent kedaluwarsa' where id = ${attachment.id}`;
    return { ok: false as const, code: "UPLOAD_EXPIRED", message: "Izin unggah sudah kedaluwarsa." };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(attachment.bucket).download(attachment.storage_key);
  if (error || !data) return { ok: false as const, code: "OBJECT_NOT_FOUND", message: "Berkas belum selesai diunggah." };
  const bytes = new Uint8Array(await data.arrayBuffer());
  const valid = bytes.length > 0
    && bytes.length <= 2_000_000
    && validSignature(bytes, attachment.mime_type)
    && await canDecodeImage(bytes, attachment.mime_type);
  if (!valid) {
    await supabase.storage.from(attachment.bucket).remove([attachment.storage_key]);
    await tx`update app.attachments set status = 'REJECTED', failure_reason = 'Ukuran atau signature berkas tidak sesuai' where id = ${attachment.id}`;
    return { ok: false as const, code: "UNSUPPORTED_MEDIA", message: "Isi berkas tidak cocok dengan tipe foto yang diizinkan." };
  }
  const updated = await tx<Array<AttachmentRow>>`
    update app.attachments set status = 'VALIDATED', size_bytes = ${bytes.length}, validated_at = clock_timestamp()
    where id = ${attachment.id}
    returning id, uploaded_by, purpose, ticket_id, bucket, storage_key, mime_type, size_bytes, status, upload_expires_at
  `;
  return { ok: true as const, attachment: updated[0] };
}

export async function cancelUpload(tx: TransactionSql, actor: Actor, attachmentId: string) {
  const rows = await tx<Array<AttachmentRow>>`
    select id, uploaded_by, purpose, ticket_id, bucket, storage_key, mime_type, size_bytes, status, upload_expires_at
    from app.attachments where id = ${attachmentId} and uploaded_by = ${actor.id} for update
  `;
  const attachment = rows[0];
  if (!attachment) throw new ApiError(404, "ATTACHMENT_NOT_FOUND", "Lampiran tidak ditemukan.");
  if (attachment.status === "LINKED") throw new ApiError(409, "ATTACHMENT_ALREADY_LINKED", "Lampiran yang telah terkait tidak dapat dibatalkan.");
  const supabase = createSupabaseAdminClient();
  await supabase.storage.from(attachment.bucket).remove([attachment.storage_key]);
  if (!["REJECTED", "EXPIRED"].includes(attachment.status)) {
    await tx`update app.attachments set status = 'EXPIRED', failure_reason = 'Dibatalkan pemilik' where id = ${attachment.id}`;
  }
}

export async function attachmentAccess(tx: TransactionSql, attachmentId: string) {
  const rows = await tx<Array<AttachmentRow>>`
    select id, uploaded_by, purpose, ticket_id, bucket, storage_key, mime_type, size_bytes, status, upload_expires_at
    from app.attachments where id = ${attachmentId} and status = 'LINKED' limit 1
  `;
  const attachment = rows[0];
  if (!attachment) throw new ApiError(404, "ATTACHMENT_NOT_FOUND", "Lampiran tidak ditemukan.");
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(attachment.bucket).createSignedUrl(attachment.storage_key, 60);
  if (error || !data) throw new ApiError(502, "STORAGE_UNAVAILABLE", "Lampiran tidak dapat dibuka saat ini.");
  return { attachment_id: attachment.id, signed_url: data.signedUrl, expires_in: 60 };
}
