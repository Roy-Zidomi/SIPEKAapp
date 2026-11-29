import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { announcementKinds, type Announcement, type AnnouncementKind } from "@/modules/announcements/model";

const hour = 3_600_000;
const day = 24 * hour;
/** An announcement is in force for at most this long; a longer matter gets a new one. */
export const maxAnnouncementDays = 31;
/** A disruption may be published after the fact, from up to this far back. */
export const maxBackdateDays = 7;

const optionalId = z.preprocess((value) => value === "" ? null : value, z.uuid().nullable().default(null));

export const announcementInputSchema = z.object({
  kind: z.enum(announcementKinds),
  title: z.string().trim().min(5).max(160),
  body: z.string().trim().max(2000).default(""),
  building_id: optionalId,
  service_domain_id: optionalId,
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
});

export const announcementUpdateSchema = announcementInputSchema.extend({
  expected_version: z.number().int().positive(),
});

export const endAnnouncementSchema = z.object({
  expected_version: z.number().int().positive(),
  note: z.preprocess(
    (value) => typeof value === "string" && value.trim() === "" ? null : value,
    z.string().trim().min(3).max(500).nullable().default(null),
  ),
});

type AnnouncementInput = z.infer<typeof announcementInputSchema>;

type AnnouncementRow = Omit<Announcement, "starts_at" | "ends_at" | "ended_at" | "updated_at"> & {
  starts_at: Date;
  ends_at: Date;
  ended_at: Date | null;
  updated_at: Date;
};

function toAnnouncement(row: AnnouncementRow): Announcement {
  return {
    ...row,
    starts_at: row.starts_at.toISOString(),
    ends_at: row.ends_at.toISOString(),
    ended_at: row.ended_at?.toISOString() ?? null,
    updated_at: row.updated_at.toISOString(),
  };
}

function selectAnnouncements(tx: TransactionSql) {
  return tx`
    select announcement.id, announcement.kind, announcement.title, announcement.body,
      announcement.building_id, building.name as building_name,
      announcement.service_domain_id, domain.name as service_domain_name,
      announcement.starts_at, announcement.ends_at, announcement.ended_at, announcement.end_note,
      announcement.version, announcement.updated_at
    from app.service_announcements announcement
    left join app.buildings building on building.id = announcement.building_id
    left join app.service_domains domain on domain.id = announcement.service_domain_id
  `;
}

/**
 * Announcements in force now, then those still to come; with `upcomingWithinHours`
 * only the ones starting within that time. Disruptions come first, newest first.
 */
export async function currentAnnouncements(
  tx: TransactionSql,
  { now = new Date(), upcomingWithinHours }: { now?: Date; upcomingWithinHours?: number } = {},
): Promise<Announcement[]> {
  const horizon = upcomingWithinHours === undefined ? null : new Date(now.getTime() + upcomingWithinHours * hour);
  const rows = await tx<AnnouncementRow[]>`
    ${selectAnnouncements(tx)}
    where announcement.ended_at is null and announcement.ends_at > ${now}
      ${horizon ? tx`and announcement.starts_at <= ${horizon}` : tx``}
    order by (announcement.starts_at > ${now}),
      case announcement.kind when 'DISRUPTION' then 0 when 'MAINTENANCE' then 1 else 2 end,
      announcement.starts_at desc, announcement.id
    limit 50
  `;
  return rows.map(toAnnouncement);
}

/** Announcements ended or run out within the last `days` days, latest first. */
export async function recentAnnouncements(
  tx: TransactionSql,
  { now = new Date(), days = 30 }: { now?: Date; days?: number } = {},
): Promise<Announcement[]> {
  const rows = await tx<AnnouncementRow[]>`
    ${selectAnnouncements(tx)}
    where (announcement.ended_at is not null or announcement.ends_at <= ${now})
      and coalesce(announcement.ended_at, announcement.ends_at) >= ${new Date(now.getTime() - days * day)}
    order by coalesce(announcement.ended_at, announcement.ends_at) desc, announcement.id
    limit 50
  `;
  return rows.map(toAnnouncement);
}

async function announcementById(tx: TransactionSql, id: string): Promise<Announcement> {
  const rows = await tx<AnnouncementRow[]>`${selectAnnouncements(tx)} where announcement.id = ${id}`;
  if (!rows[0]) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Pengumuman tidak ditemukan.");
  return toAnnouncement(rows[0]);
}

function windowError(field: "starts_at" | "ends_at", message: string): never {
  throw new ApiError(422, "INVALID_ANNOUNCEMENT_WINDOW", message, { [field]: [message] });
}

function checkWindow(input: AnnouncementInput, now: Date, startsChanged: boolean) {
  const startsAt = new Date(input.starts_at).getTime();
  const endsAt = new Date(input.ends_at).getTime();
  if (endsAt <= startsAt) windowError("ends_at", "Waktu selesai harus setelah waktu mulai.");
  if (endsAt - startsAt > maxAnnouncementDays * day) windowError("ends_at", `Pengumuman berlaku paling lama ${maxAnnouncementDays} hari.`);
  if (endsAt <= now.getTime()) windowError("ends_at", "Waktu selesai sudah lewat.");
  if (startsChanged && startsAt < now.getTime() - maxBackdateDays * day) {
    windowError("starts_at", `Waktu mulai paling lama ${maxBackdateDays} hari ke belakang.`);
  }
}

async function checkScope(tx: TransactionSql, input: Pick<AnnouncementInput, "building_id" | "service_domain_id">) {
  if (input.building_id) {
    const rows = await tx`select id from app.buildings where id = ${input.building_id} and is_active`;
    if (!rows[0]) throw new ApiError(422, "INVALID_ANNOUNCEMENT_SCOPE", "Pilih gedung yang aktif.", { building_id: ["Pilih gedung yang aktif."] });
  }
  if (input.service_domain_id) {
    const rows = await tx`select id from app.service_domains where id = ${input.service_domain_id} and is_active`;
    if (!rows[0]) throw new ApiError(422, "INVALID_ANNOUNCEMENT_SCOPE", "Pilih layanan yang aktif.", { service_domain_id: ["Pilih layanan yang aktif."] });
  }
}

async function audit(tx: TransactionSql, actor: Actor, action: string, id: string, changes: object, requestId: string) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, 'announcement', ${id}, ${tx.json(changes as never)}, ${requestId})
  `;
}

function auditFields(input: AnnouncementInput) {
  return {
    kind: input.kind,
    title: input.title,
    building_id: input.building_id,
    service_domain_id: input.service_domain_id,
    starts_at: new Date(input.starts_at).toISOString(),
    ends_at: new Date(input.ends_at).toISOString(),
  };
}

export async function publishAnnouncement(
  tx: TransactionSql,
  actor: Actor,
  input: AnnouncementInput,
  requestId: string,
  now = new Date(),
): Promise<Announcement> {
  checkWindow(input, now, true);
  await checkScope(tx, input);
  const rows = await tx<Array<{ id: string }>>`
    insert into app.service_announcements
      (kind, title, body, building_id, service_domain_id, starts_at, ends_at, created_by, updated_by)
    values (${input.kind}, ${input.title}, ${input.body}, ${input.building_id}, ${input.service_domain_id},
      ${input.starts_at}, ${input.ends_at}, ${actor.id}, ${actor.id})
    returning id
  `;
  await audit(tx, actor, "ANNOUNCEMENT_PUBLISHED", rows[0].id, auditFields(input), requestId);
  return announcementById(tx, rows[0].id);
}

type LockedAnnouncement = {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  building_id: string | null;
  service_domain_id: string | null;
  starts_at: Date;
  ends_at: Date;
  ended_at: Date | null;
  version: number;
};

async function lockAnnouncement(tx: TransactionSql, id: string, expectedVersion: number, now: Date) {
  const rows = await tx<LockedAnnouncement[]>`
    select id, kind, title, body, building_id, service_domain_id, starts_at, ends_at, ended_at, version
    from app.service_announcements where id = ${id}
    for update
  `;
  const current = rows[0];
  if (!current) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Pengumuman tidak ditemukan.");
  if (current.ended_at || current.ends_at.getTime() <= now.getTime()) {
    throw new ApiError(409, "ANNOUNCEMENT_OVER", "Pengumuman ini sudah berakhir dan disimpan sebagai riwayat.");
  }
  if (current.version !== expectedVersion) {
    throw new ApiError(409, "VERSION_CONFLICT", "Pengumuman baru saja diubah orang lain. Muat ulang lalu coba kembali.");
  }
  return current;
}

/** Corrects or extends an announcement that is still in force or yet to come. */
export async function updateAnnouncement(
  tx: TransactionSql,
  actor: Actor,
  id: string,
  input: z.infer<typeof announcementUpdateSchema>,
  requestId: string,
  now = new Date(),
): Promise<Announcement> {
  const current = await lockAnnouncement(tx, id, input.expected_version, now);
  const startsChanged = current.starts_at.getTime() !== new Date(input.starts_at).getTime();
  checkWindow(input, now, startsChanged);
  if (current.building_id !== input.building_id || current.service_domain_id !== input.service_domain_id) {
    await checkScope(tx, input);
  }
  const before = auditFields({ ...current, starts_at: current.starts_at.toISOString(), ends_at: current.ends_at.toISOString() });
  const after = auditFields(input);
  const changed = (Object.keys(after) as Array<keyof typeof after>).filter((key) => before[key] !== after[key]);
  const bodyChanged = current.body !== input.body;
  if (!changed.length && !bodyChanged) return announcementById(tx, id);
  await tx`
    update app.service_announcements
    set kind = ${input.kind}, title = ${input.title}, body = ${input.body},
      building_id = ${input.building_id}, service_domain_id = ${input.service_domain_id},
      starts_at = ${input.starts_at}, ends_at = ${input.ends_at},
      updated_by = ${actor.id}, version = version + 1
    where id = ${id}
  `;
  await audit(tx, actor, "ANNOUNCEMENT_UPDATED", id, {
    from: Object.fromEntries(changed.map((key) => [key, before[key]])),
    to: Object.fromEntries(changed.map((key) => [key, after[key]])),
    ...(bodyChanged ? { body_changed: true } : {}),
  }, requestId);
  return announcementById(tx, id);
}

/** Ends an announcement now: a disruption resolved early, or planned work called off. */
export async function endAnnouncement(
  tx: TransactionSql,
  actor: Actor,
  id: string,
  input: z.infer<typeof endAnnouncementSchema>,
  requestId: string,
  now = new Date(),
): Promise<Announcement> {
  const current = await lockAnnouncement(tx, id, input.expected_version, now);
  await tx`
    update app.service_announcements
    set ended_at = ${now}, ended_by = ${actor.id}, end_note = ${input.note},
      updated_by = ${actor.id}, version = version + 1
    where id = ${id}
  `;
  await audit(tx, actor, "ANNOUNCEMENT_ENDED", id, {
    title: current.title,
    ...(current.starts_at.getTime() > now.getTime() ? { before_start: true } : {}),
    ...(input.note ? { note: input.note } : {}),
  }, requestId);
  return announcementById(tx, id);
}
