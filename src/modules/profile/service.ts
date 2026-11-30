import "server-only";

import sharp from "sharp";

import type { Actor } from "@/lib/auth/actor";
import { withDatabaseRetry } from "@/lib/db/client";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { z } from "zod";

import type { avatarCompleteSchema, avatarUploadIntentSchema } from "@/modules/profile/schemas";

const avatarBucket = "profile-avatars";
const avatarUrlLifetime = 60 * 10;

type AvatarIntent = z.infer<typeof avatarUploadIntentSchema>;
type AvatarComplete = z.infer<typeof avatarCompleteSchema>;

export type ProfileRecord = {
  user_id: string;
  display_name: string;
  email: string;
  role: Actor["role"];
  avatar_path: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

export type PublicProfile = {
  id: string;
  display_name: string;
  email: string;
  role: Actor["role"];
  is_active: boolean;
  created_at: string;
  updated_at: string;
  has_avatar: boolean;
  avatar_url: string | null;
  avatar_expires_in: number | null;
};

function extension(mime: AvatarIntent["mime_type"]) {
  return mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
}

function validSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);
  }
  return bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}

async function canDecodeAvatar(bytes: Uint8Array, mime: string): Promise<boolean> {
  try {
    const expected = mime === "image/jpeg" ? "jpeg" : mime === "image/png" ? "png" : "webp";
    const image = sharp(bytes, { failOn: "error", limitInputPixels: 16_000_000 });
    const metadata = await image.metadata();
    if (metadata.format !== expected || !metadata.width || !metadata.height) return false;
    if (metadata.width > 4_000 || metadata.height > 4_000) return false;
    await image.clone().resize({ width: 2, height: 2, fit: "inside" }).toBuffer();
    return true;
  } catch {
    return false;
  }
}

async function signedAvatarUrl(path: string | null) {
  if (!path) return { avatar_url: null, avatar_expires_in: null };
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(avatarBucket).createSignedUrl(path, avatarUrlLifetime);
  if (error || !data) return { avatar_url: null, avatar_expires_in: null };
  return { avatar_url: data.signedUrl, avatar_expires_in: avatarUrlLifetime };
}

export async function getActorAvatarUrl(userId: string): Promise<string | null> {
  try {
    const rows = await withDatabaseRetry((sql) => sql<Array<{ avatar_path: string | null }>>`
      select avatar_path
      from app.users
      where id = ${userId}
      limit 1
    `);
    const avatarPath = rows[0]?.avatar_path;
    if (!avatarPath) return null;
    const { avatar_url } = await signedAvatarUrl(avatarPath);
    return avatar_url;
  } catch {
    return null;
  }
}

export async function profileRecord(tx: TransactionSql, actor: Actor): Promise<ProfileRecord> {
  const rows = await tx<Array<ProfileRecord>>`
    select profile.id as user_id, profile.display_name, profile.email, account_role.code as role,
      profile.avatar_path, profile.is_active, profile.created_at, profile.updated_at
    from app.users as profile
    join app.roles as account_role on account_role.id = profile.role_id
    where profile.id = ${actor.id}
    limit 1
  `;
  if (!rows[0]) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profil pengguna tidak ditemukan.");
  return rows[0];
}

export async function publicProfile(profile: ProfileRecord): Promise<PublicProfile> {
  const avatar = await signedAvatarUrl(profile.avatar_path);
  return {
    id: profile.user_id,
    display_name: profile.display_name,
    email: profile.email,
    role: profile.role,
    is_active: profile.is_active,
    created_at: new Date(profile.created_at).toISOString(),
    updated_at: new Date(profile.updated_at).toISOString(),
    has_avatar: Boolean(profile.avatar_path),
    ...avatar,
  };
}

async function updateOwnProfile(tx: TransactionSql, displayName: string, avatarPath: string | null) {
  const rows = await tx<Array<ProfileRecord>>`
    select * from app.update_own_profile(${displayName}, ${avatarPath})
  `;
  if (!rows[0]) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profil pengguna tidak ditemukan.");
  return rows[0];
}

async function auditProfileChange(
  tx: TransactionSql,
  actor: Actor,
  action: string,
  changes: Record<string, unknown>,
  requestId: string,
) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, 'user_profile', ${actor.id}, ${tx.json(changes as never)}, ${requestId})
  `;
}

export async function updateDisplayName(
  tx: TransactionSql,
  actor: Actor,
  displayName: string,
  requestId: string,
) {
  const current = await profileRecord(tx, actor);
  if (current.display_name === displayName) return current;
  const updated = await updateOwnProfile(tx, displayName, current.avatar_path);
  await auditProfileChange(tx, actor, "PROFILE_NAME_UPDATED", {
    before: current.display_name,
    after: updated.display_name,
  }, requestId);
  return updated;
}

export async function createAvatarUploadIntent(actor: Actor, input: AvatarIntent) {
  const path = `${actor.id}/${crypto.randomUUID()}.${extension(input.mime_type)}`;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(avatarBucket).createSignedUploadUrl(path);
  if (error || !data) throw new ApiError(502, "AVATAR_STORAGE_UNAVAILABLE", "Penyimpanan foto profil tidak dapat dihubungi.");
  return {
    path: data.path,
    token: data.token,
    mime_type: input.mime_type,
    max_size_bytes: 1_000_000,
  };
}

export async function completeAvatarUpload(
  tx: TransactionSql,
  actor: Actor,
  input: AvatarComplete,
  requestId: string,
) {
  if (!input.path.startsWith(`${actor.id}/`)) {
    throw new ApiError(403, "INVALID_AVATAR_PATH", "Foto profil tidak dimiliki oleh akun ini.");
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(avatarBucket).download(input.path);
  if (error || !data) throw new ApiError(422, "AVATAR_NOT_UPLOADED", "Foto profil belum selesai diunggah.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  const valid = bytes.length > 0
    && bytes.length <= 1_000_000
    && validSignature(bytes, input.mime_type)
    && await canDecodeAvatar(bytes, input.mime_type);
  if (!valid) {
    await supabase.storage.from(avatarBucket).remove([input.path]);
    throw new ApiError(415, "INVALID_AVATAR_FILE", "Isi berkas tidak cocok dengan format foto profil yang diizinkan.");
  }

  const current = await profileRecord(tx, actor);
  const updated = await updateOwnProfile(tx, current.display_name, input.path);
  await auditProfileChange(tx, actor, "PROFILE_AVATAR_UPDATED", {
    replaced_existing_avatar: Boolean(current.avatar_path),
    mime_type: input.mime_type,
    size_bytes: bytes.length,
  }, requestId);
  return { profile: updated, previous_path: current.avatar_path };
}

export async function removeAvatar(tx: TransactionSql, actor: Actor, requestId: string) {
  const current = await profileRecord(tx, actor);
  if (!current.avatar_path) return { profile: current, removed_path: null };
  const updated = await updateOwnProfile(tx, current.display_name, null);
  await auditProfileChange(tx, actor, "PROFILE_AVATAR_REMOVED", { removed: true }, requestId);
  return { profile: updated, removed_path: current.avatar_path };
}

export async function deleteAvatarObject(path: string | null) {
  if (!path) return;
  const supabase = createSupabaseAdminClient();
  await supabase.storage.from(avatarBucket).remove([path]);
}
