import "server-only";

import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createNotification } from "@/modules/notifications/service";
import type {
  bookableResourcePolicySchema,
  bookingDecisionSchema,
  bookingTransitionSchema,
  cancelBookingSchema,
  checkInBookingSchema,
  checkOutBookingSchema,
  createBookableResourceSchema,
  createBookingSchema,
  createResourceBlackoutSchema,
} from "@/modules/bookings/schemas";

type CreateBookingInput = z.infer<typeof createBookingSchema>;
type BookingDecisionInput = z.infer<typeof bookingDecisionSchema>;
type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
type CheckInInput = z.infer<typeof checkInBookingSchema>;
type CheckOutInput = z.infer<typeof checkOutBookingSchema>;
type BookingTransitionInput = z.infer<typeof bookingTransitionSchema>;
type CreateResourceInput = z.infer<typeof createBookableResourceSchema>;
type ResourcePolicyInput = z.infer<typeof bookableResourcePolicySchema>;
type CreateBlackoutInput = z.infer<typeof createResourceBlackoutSchema>;

type LockedBooking = {
  id: string;
  requester_id: string;
  resource_id: string;
  purpose: string;
  participant_count: number;
  status: string;
  version: number;
  starts_at: Date;
  ends_at: Date;
  cancellation_cutoff_minutes: number;
  check_in_before_minutes: number;
  check_in_after_minutes: number;
};

async function lockedBooking(tx: TransactionSql, bookingId: string): Promise<LockedBooking> {
  const rows = await tx<Array<LockedBooking>>`
    select booking.id, booking.requester_id, booking.resource_id, booking.purpose, booking.participant_count,
      booking.status, booking.version, booking.starts_at, booking.ends_at,
      resource.cancellation_cutoff_minutes, resource.check_in_before_minutes,
      resource.check_in_after_minutes
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    where booking.id = ${bookingId}
    for update of booking
  `;
  if (!rows[0]) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
  return rows[0];
}

function assertVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError(409, "VERSION_CONFLICT", "Booking telah berubah. Muat ulang lalu coba kembali.");
}

async function history(
  tx: TransactionSql,
  actor: Actor,
  bookingId: string,
  fromStatus: string | null,
  toStatus: string,
  requestId: string,
  reason?: string | null,
) {
  await tx`
    insert into app.booking_histories
      (booking_id, changed_by, from_status, to_status, reason, request_id)
    values (${bookingId}, ${actor.id}, ${fromStatus}, ${toStatus}, ${reason ?? null}, ${requestId})
  `;
}

async function audit(tx: TransactionSql, actor: Actor, bookingId: string, action: string, changes: object, requestId: string, resourceType = "booking") {
  await tx`
    insert into app.activity_logs
      (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, ${resourceType}, ${bookingId}, ${tx.json(changes as never)}, ${requestId})
  `;
}

async function notifyBookingAdmins(tx: TransactionSql, bookingId: string, eventKey: string, title: string, body: string) {
  const admins = await tx<Array<{ id: string }>>`select user_id as id from app.active_user_ids_for_role('ADMIN')`;
  for (const admin of admins) {
    await createNotification(tx, {
      recipientId: admin.id,
      type: "BOOKING_UPDATE",
      resourceType: "BOOKING",
      resourceId: bookingId,
      eventKey,
      title,
      body,
      actionUrl: `/app/bookings/${bookingId}`,
    });
  }
}

export async function createBooking(tx: TransactionSql, actor: Actor, input: CreateBookingInput, requestId: string) {
  const resources = await tx<Array<{ id: string; name: string; lead_time_minutes: number }>>`
    select id, name, lead_time_minutes
    from app.bookable_resources
    where id = ${input.resource_id} and is_active
  `;
  const resource = resources[0];
  if (!resource) throw new ApiError(422, "RESOURCE_UNAVAILABLE", "Ruang tidak tersedia.");
  const startsAt = new Date(input.starts_at);
  if (startsAt.getTime() < Date.now() + resource.lead_time_minutes * 60_000) {
    throw new ApiError(422, "LEAD_TIME_REQUIRED", `Booking harus diajukan minimal ${resource.lead_time_minutes} menit sebelum digunakan.`);
  }
  const available = await tx<Array<{ available: boolean }>>`
    select app.booking_slot_available(${input.resource_id}, ${input.starts_at}, ${input.ends_at}) as available
  `;
  if (!available[0]?.available) throw new ApiError(409, "BOOKING_CONFLICT", "Slot tidak tersedia. Pilih waktu lain.");

  const rows = await tx<Array<{ id: string; status: string; version: number; created_at: Date }>>`
    insert into app.bookings
      (resource_id, requester_id, purpose, participant_count, starts_at, ends_at)
    values
      (${input.resource_id}, ${actor.id}, ${input.purpose}, ${input.participant_count}, ${input.starts_at}, ${input.ends_at})
    returning id, status, version, created_at
  `;
  const booking = rows[0];
  await history(tx, actor, booking.id, null, "PENDING_APPROVAL", requestId, "Booking diajukan");
  await audit(tx, actor, booking.id, "BOOKING_SUBMITTED", { resource_id: input.resource_id }, requestId);
  const admins = await tx<Array<{ id: string }>>`
    select user_id as id from app.active_user_ids_for_role('ADMIN')
  `;
  for (const admin of admins) {
    await createNotification(tx, {
      recipientId: admin.id,
      type: "BOOKING_SUBMITTED",
      resourceType: "BOOKING",
      resourceId: booking.id,
      eventKey: `BOOKING:SUBMITTED:${booking.id}`,
      title: "Permintaan booking baru",
      body: `${resource.name}: ${input.purpose}`,
      actionUrl: `/app/bookings/${booking.id}`,
    });
  }
  return booking;
}

export async function decideBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: BookingDecisionInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  if (booking.status !== "PENDING_APPROVAL") throw new ApiError(409, "INVALID_BOOKING_STATE", "Booking tidak menunggu keputusan.");
  const next = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
  if (next === "APPROVED") {
    if (booking.starts_at.getTime() <= Date.now()) {
      throw new ApiError(409, "BOOKING_EXPIRED", "Waktu mulai booking sudah lewat. Tolak permintaan ini agar pemohon dapat mengajukan ulang.");
    }
    // A closure being created for this room holds the row FOR UPDATE, so an approval
    // waits for it and then sees the closure instead of slipping in beside it.
    const resources = await tx<Array<{ capacity: number }>>`
      select capacity from app.bookable_resources where id = ${booking.resource_id} for share
    `;
    if (resources[0] && booking.participant_count > resources[0].capacity) {
      throw new ApiError(422, "CAPACITY_EXCEEDED", `Jumlah peserta (${booking.participant_count}) melebihi kapasitas ruang saat ini (${resources[0].capacity}). Tolak permintaan ini atau naikkan kapasitas ruang.`);
    }
    const available = await tx<Array<{ available: boolean }>>`
      select app.booking_slot_available(${booking.resource_id}, ${booking.starts_at}, ${booking.ends_at}) as available
    `;
    if (!available[0]?.available) throw new ApiError(409, "BOOKING_CONFLICT", "Slot sudah tidak tersedia.");
  }
  await tx`
    update app.bookings
    set status = ${next}, decision_reason = ${input.reason ?? null}, decided_by = ${actor.id},
      decided_at = clock_timestamp(), version = version + 1
    where id = ${booking.id}
  `;
  await history(tx, actor, booking.id, booking.status, next, requestId, input.reason);
  await audit(tx, actor, booking.id, `BOOKING_${input.decision}`, { from: booking.status, to: next }, requestId);
  await createNotification(tx, {
    recipientId: booking.requester_id,
    type: "BOOKING_DECISION",
    resourceType: "BOOKING",
    resourceId: booking.id,
    eventKey: `BOOKING:${next}:${booking.id}`,
    title: next === "APPROVED" ? "Booking disetujui" : "Booking ditolak",
    body: next === "APPROVED" ? "Booking Anda telah disetujui Admin." : `Booking ditolak: ${input.reason}`,
    actionUrl: `/app/bookings/${booking.id}`,
  });
  return { id: booking.id, status: next, version: booking.version + 1 };
}

export async function cancelBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: CancelBookingInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  if (!["PENDING_APPROVAL", "APPROVED"].includes(booking.status)) throw new ApiError(409, "INVALID_BOOKING_STATE", "Booking tidak dapat dibatalkan.");
  if (actor.role === "REPORTER") {
    if (booking.requester_id !== actor.id) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
    const cutoff = booking.starts_at.getTime() - booking.cancellation_cutoff_minutes * 60_000;
    if (Date.now() >= cutoff) throw new ApiError(422, "CANCELLATION_CUTOFF", "Batas pembatalan mandiri telah lewat. Hubungi Admin.");
  }
  await tx`
    update app.bookings set status = 'CANCELLED', cancelled_by = ${actor.id},
      cancellation_reason = ${input.reason}, cancelled_at = clock_timestamp(), version = version + 1
    where id = ${booking.id}
  `;
  await history(tx, actor, booking.id, booking.status, "CANCELLED", requestId, input.reason);
  await audit(tx, actor, booking.id, "BOOKING_CANCELLED", { from: booking.status }, requestId);
  if (actor.role === "ADMIN") {
    await createNotification(tx, {
      recipientId: booking.requester_id,
      type: "BOOKING_DECISION",
      resourceType: "BOOKING",
      resourceId: booking.id,
      eventKey: `BOOKING:CANCELLED:${booking.id}`,
      title: "Booking dibatalkan Admin",
      body: input.reason,
      actionUrl: `/app/bookings/${booking.id}`,
    });
  } else {
    await notifyBookingAdmins(tx, booking.id, `BOOKING:CANCELLED:${booking.id}`, "Booking dibatalkan pemohon", input.reason);
  }
  return { id: booking.id, status: "CANCELLED", version: booking.version + 1 };
}

export async function checkInBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: CheckInInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  if (booking.requester_id !== actor.id) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
  if (booking.status !== "APPROVED") throw new ApiError(409, "INVALID_BOOKING_STATE", "Booking belum dapat check-in.");
  const now = Date.now();
  const windowStart = booking.starts_at.getTime() - booking.check_in_before_minutes * 60_000;
  const windowEnd = booking.starts_at.getTime() + booking.check_in_after_minutes * 60_000;
  if (now < windowStart || now > windowEnd) throw new ApiError(422, "CHECK_IN_WINDOW", "Check-in hanya tersedia pada jendela waktu penggunaan.");
  await tx`update app.bookings set status = 'CHECKED_IN', checked_in_at = clock_timestamp(), version = version + 1 where id = ${booking.id}`;
  await history(tx, actor, booking.id, booking.status, "CHECKED_IN", requestId, "Pemohon telah check-in");
  await audit(tx, actor, booking.id, "BOOKING_CHECKED_IN", {}, requestId);
  await notifyBookingAdmins(tx, booking.id, `BOOKING:CHECKED_IN:${booking.id}`, "Pemohon telah check-in", booking.purpose);
  return { id: booking.id, status: "CHECKED_IN", version: booking.version + 1 };
}

/**
 * The requester checks out of a room they checked in to. The booking is
 * COMPLETED at once; the confirmations and notes stay in its history for the Admin.
 */
export async function checkOutBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: CheckOutInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  if (booking.requester_id !== actor.id) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
  if (booking.status !== "CHECKED_IN") throw new ApiError(409, "INVALID_BOOKING_STATE", "Checkout hanya dapat dilakukan setelah check-in.");
  const reason = `Pemohon selesai menggunakan ruang: ruang dirapikan, lampu dan perangkat dimatikan, tidak ada barang tertinggal.${input.notes ? ` Catatan: ${input.notes}` : ""}`;
  await tx`update app.bookings set status = 'COMPLETED', completed_at = clock_timestamp(), version = version + 1 where id = ${booking.id}`;
  await history(tx, actor, booking.id, booking.status, "COMPLETED", requestId, reason);
  await audit(tx, actor, booking.id, "BOOKING_CHECKED_OUT", { has_notes: Boolean(input.notes) }, requestId);
  await notifyBookingAdmins(tx, booking.id, `BOOKING:CHECKED_OUT:${booking.id}`, "Pemohon selesai menggunakan ruang", input.notes ?? booking.purpose);
  return { id: booking.id, status: "COMPLETED", version: booking.version + 1 };
}

export async function transitionBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: BookingTransitionInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  const next = input.action === "COMPLETE" ? "COMPLETED" : "NO_SHOW";
  if (input.action === "COMPLETE" && booking.status !== "CHECKED_IN") throw new ApiError(409, "INVALID_BOOKING_STATE", "Hanya booking berstatus Sedang digunakan yang dapat diselesaikan.");
  if (input.action === "MARK_NO_SHOW" && (booking.status !== "APPROVED" || Date.now() <= booking.starts_at.getTime() + booking.check_in_after_minutes * 60_000)) {
    throw new ApiError(409, "INVALID_BOOKING_STATE", "Booking belum dapat ditandai tidak hadir.");
  }
  await tx`update app.bookings set status = ${next}, completed_at = clock_timestamp(), version = version + 1 where id = ${booking.id}`;
  await history(tx, actor, booking.id, booking.status, next, requestId, input.reason);
  await audit(tx, actor, booking.id, `BOOKING_${input.action}`, { from: booking.status, to: next }, requestId);
  await createNotification(tx, {
    recipientId: booking.requester_id,
    type: "BOOKING_DECISION",
    resourceType: "BOOKING",
    resourceId: booking.id,
    eventKey: `BOOKING:${next}:${booking.id}`,
    title: next === "COMPLETED" ? "Booking selesai" : "Booking ditandai tidak hadir",
    body: input.reason ?? (next === "COMPLETED" ? "Penggunaan ruangan telah diselesaikan." : "Anda tidak melakukan check-in dalam jendela waktu."),
    actionUrl: `/app/bookings/${booking.id}`,
  });
  return { id: booking.id, status: next, version: booking.version + 1 };
}

export async function setBookableResourceActive(
  tx: TransactionSql,
  actor: Actor,
  resourceId: string,
  input: { is_active: boolean; reason: string },
  requestId: string,
) {
  const rows = await tx<Array<{ id: string; is_active: boolean }>>`
    update app.bookable_resources set is_active = ${input.is_active} where id = ${resourceId}
    returning id, is_active
  `;
  if (!rows[0]) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Ruang tidak ditemukan.");
  await audit(tx, actor, resourceId, "BOOKABLE_RESOURCE_UPDATED", { is_active: input.is_active, reason: input.reason }, requestId, "bookable_resource");
  return rows[0];
}

export async function createBookableResource(tx: TransactionSql, actor: Actor, input: CreateResourceInput, requestId: string) {
  const rows = await tx<Array<{ id: string }>>`
    insert into app.bookable_resources
      (room_id, code, name, resource_type, description, capacity, min_duration_minutes,
       max_duration_minutes, lead_time_minutes)
    values
      (${input.room_id}, ${input.code.toUpperCase()}, ${input.name}, ${input.resource_type},
       ${input.description ?? null}, ${input.capacity}, ${input.min_duration_minutes},
       ${input.max_duration_minutes}, ${input.lead_time_minutes})
    returning id
  `;
  const resourceId = rows[0].id;
  if (input.feature_ids.length) {
    const inserted = await tx`
      insert into app.bookable_resource_features (resource_id, feature_id)
      select ${resourceId}, feature.id from app.resource_features feature
      where feature.id in ${tx(input.feature_ids)} and feature.is_active
      returning feature_id
    `;
    if (inserted.length !== input.feature_ids.length) throw new ApiError(422, "INVALID_FEATURE", "Fitur ruang tidak valid.");
  }
  for (let day = 1; day <= 6; day += 1) {
    await tx`
      insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at)
      values (${resourceId}, ${day}, time '07:00', time '21:00')
    `;
  }
  await audit(tx, actor, resourceId, "BOOKABLE_RESOURCE_CREATED", { room_id: input.room_id }, requestId, "bookable_resource");
  return { id: resourceId };
}

const policyFields = [
  "name", "resource_type", "description", "capacity", "min_duration_minutes", "max_duration_minutes",
  "lead_time_minutes", "cancellation_cutoff_minutes", "check_in_before_minutes", "check_in_after_minutes",
] as const;

type PolicyRow = Record<(typeof policyFields)[number], string | number | null> & { revision: string };

/**
 * Replaces a room's policy, weekly hours and features. Approved bookings stay as
 * they are; requests still waiting are checked against the new rules when an
 * Admin approves them. `expected_revision` stops two Admins overwriting each other.
 */
export async function updateBookableResourcePolicy(
  tx: TransactionSql,
  actor: Actor,
  resourceId: string,
  input: ResourcePolicyInput,
  requestId: string,
) {
  const rows = await tx<PolicyRow[]>`
    select name, resource_type, description, capacity, min_duration_minutes, max_duration_minutes,
      lead_time_minutes, cancellation_cutoff_minutes, check_in_before_minutes, check_in_after_minutes,
      updated_at::text as revision
    from app.bookable_resources where id = ${resourceId}
    for update
  `;
  const current = rows[0];
  if (!current) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Ruang tidak ditemukan.");
  if (current.revision !== input.expected_revision) {
    throw new ApiError(409, "VERSION_CONFLICT", "Aturan ruang ini baru saja diubah. Muat ulang halaman lalu ulangi perubahan Anda.");
  }

  const updated = await tx<Array<{ revision: string }>>`
    update app.bookable_resources set
      name = ${input.name}, resource_type = ${input.resource_type}, description = ${input.description ?? null},
      capacity = ${input.capacity}, min_duration_minutes = ${input.min_duration_minutes},
      max_duration_minutes = ${input.max_duration_minutes}, lead_time_minutes = ${input.lead_time_minutes},
      cancellation_cutoff_minutes = ${input.cancellation_cutoff_minutes},
      check_in_before_minutes = ${input.check_in_before_minutes}, check_in_after_minutes = ${input.check_in_after_minutes}
    where id = ${resourceId}
    returning updated_at::text as revision
  `;

  // Only features still offered are managed here; a retired feature stays mapped
  // because the form cannot show it, and it is hidden from requesters anyway.
  const mapped = await tx<Array<{ feature_id: string }>>`
    select mapping.feature_id
    from app.bookable_resource_features mapping
    join app.resource_features feature on feature.id = mapping.feature_id and feature.is_active
    where mapping.resource_id = ${resourceId}
  `;
  const currentFeatures = new Set(mapped.map((row) => row.feature_id));
  const removed = [...currentFeatures].filter((id) => !input.feature_ids.includes(id));
  const added = input.feature_ids.filter((id) => !currentFeatures.has(id));
  if (removed.length) {
    await tx`delete from app.bookable_resource_features where resource_id = ${resourceId} and feature_id in ${tx(removed)}`;
  }
  if (added.length) {
    const inserted = await tx`
      insert into app.bookable_resource_features (resource_id, feature_id)
      select ${resourceId}, feature.id from app.resource_features feature
      where feature.id in ${tx(added)} and feature.is_active
      returning feature_id
    `;
    if (inserted.length !== added.length) throw new ApiError(422, "INVALID_FEATURE", "Satu atau lebih fitur sudah tidak aktif. Muat ulang halaman.");
  }

  const openDays = new Map(input.hours.map((day) => [day.day_of_week, day]));
  for (let day = 0; day <= 6; day += 1) {
    const open = openDays.get(day);
    if (open) {
      await tx`
        insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at, is_active)
        values (${resourceId}, ${day}, ${open.opens_at}::time, ${open.closes_at}::time, true)
        on conflict (resource_id, day_of_week) do update
          set opens_at = excluded.opens_at, closes_at = excluded.closes_at, is_active = true
      `;
    } else {
      await tx`
        update app.resource_availability_rules set is_active = false
        where resource_id = ${resourceId} and day_of_week = ${day} and is_active
      `;
    }
  }

  const changed = policyFields.filter((field) => String(current[field] ?? "") !== String(input[field] ?? ""));
  await audit(tx, actor, resourceId, "BOOKABLE_RESOURCE_POLICY_UPDATED", {
    before: Object.fromEntries(changed.map((field) => [field, current[field]])),
    after: Object.fromEntries(changed.map((field) => [field, input[field] ?? null])),
    hours: input.hours.map((day) => `${day.day_of_week}:${day.opens_at}-${day.closes_at}`),
    features_added: added.length,
    features_removed: removed.length,
    reason: input.reason,
  }, requestId, "bookable_resource");
  return { id: resourceId, revision: updated[0].revision };
}

/** A closure may start a few minutes in the past, so one entered "from now" survives form latency and clock drift. */
const blackoutStartGraceMs = 5 * 60_000;

function conflictMessage(approved: number, pending: number) {
  const parts = [
    approved ? `${approved} booking yang sudah disetujui` : "",
    pending ? `${pending} permintaan yang menunggu persetujuan` : "",
  ].filter(Boolean);
  return `Rentang ini mengenai ${parts.join(" dan ")}. Centang "Batalkan booking yang bentrok" agar booking tersebut dibatalkan dan pemohonnya diberi tahu, atau pilih waktu lain.`;
}

/**
 * Closes a room for an exam, repair or event. Bookings inside the closure are
 * only touched when the Admin asks for it: approved ones are cancelled and waiting
 * requests rejected, each with its history, audit and a notice to the requester.
 */
export async function createResourceBlackout(
  tx: TransactionSql,
  actor: Actor,
  resourceId: string,
  input: CreateBlackoutInput,
  requestId: string,
  now = new Date(),
) {
  // Serialises with approvals of this room, which hold the same row FOR SHARE.
  const resources = await tx<Array<{ id: string }>>`
    select id from app.bookable_resources where id = ${resourceId} for update
  `;
  if (!resources[0]) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Ruang tidak ditemukan.");
  const startsAt = new Date(input.starts_at);
  const endsAt = new Date(input.ends_at);
  if (startsAt.getTime() < now.getTime() - blackoutStartGraceMs) {
    throw new ApiError(422, "BLACKOUT_IN_PAST", "Waktu mulai penutupan sudah lewat. Mulai dari sekarang atau waktu yang akan datang.", {
      starts_at: ["Waktu mulai penutupan sudah lewat."],
    });
  }

  const affected = await tx<Array<{ id: string; status: string; version: number }>>`
    select id, status, version from app.bookings
    where resource_id = ${resourceId}
      and status in ('PENDING_APPROVAL', 'APPROVED', 'CHECKED_IN')
      and tstzrange(starts_at, ends_at, '[)') && tstzrange(${startsAt}, ${endsAt}, '[)')
    order by starts_at, id
    for update
  `;
  if (affected.some((booking) => booking.status === "CHECKED_IN")) {
    throw new ApiError(409, "BLACKOUT_ROOM_IN_USE", "Ruang sedang dipakai oleh booking yang sudah check-in pada rentang ini. Selesaikan booking itu terlebih dahulu atau mulai penutupan setelahnya.");
  }
  const approved = affected.filter((booking) => booking.status === "APPROVED");
  const pending = affected.filter((booking) => booking.status === "PENDING_APPROVAL");
  if (affected.length && !input.resolve_conflicts) {
    throw new ApiError(409, "BLACKOUT_CONFLICT", conflictMessage(approved.length, pending.length));
  }

  const reason = `Ruang ditutup: ${input.reason}`;
  for (const booking of approved) {
    await cancelBooking(tx, actor, booking.id, { expected_version: booking.version, reason }, requestId);
  }
  for (const booking of pending) {
    await decideBooking(tx, actor, booking.id, { decision: "REJECT", expected_version: booking.version, reason }, requestId);
  }

  const rows = await tx<Array<{ id: string; starts_at: Date; ends_at: Date; reason: string }>>`
    insert into app.resource_blackouts (resource_id, starts_at, ends_at, reason, created_by)
    values (${resourceId}, ${startsAt}, ${endsAt}, ${input.reason}, ${actor.id})
    returning id, starts_at, ends_at, reason
  `;
  await audit(tx, actor, resourceId, "RESOURCE_BLACKOUT_CREATED", {
    blackout_id: rows[0].id,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: input.reason,
    cancelled_booking_ids: approved.map((booking) => booking.id),
    rejected_booking_ids: pending.map((booking) => booking.id),
  }, requestId, "bookable_resource");
  return { ...rows[0], cancelled: approved.length, rejected: pending.length };
}

/** Removes a closure entered by mistake. One that has ended stays as history. */
export async function deleteResourceBlackout(
  tx: TransactionSql,
  actor: Actor,
  resourceId: string,
  blackoutId: string,
  requestId: string,
  now = new Date(),
) {
  const rows = await tx<Array<{ id: string; starts_at: Date; ends_at: Date; reason: string }>>`
    delete from app.resource_blackouts
    where id = ${blackoutId} and resource_id = ${resourceId} and ends_at > ${now}
    returning id, starts_at, ends_at, reason
  `;
  if (!rows[0]) {
    const ended = await tx`select id from app.resource_blackouts where id = ${blackoutId} and resource_id = ${resourceId}`;
    if (ended[0]) throw new ApiError(409, "BLACKOUT_ENDED", "Penutupan yang sudah berakhir disimpan sebagai riwayat dan tidak dapat dihapus.");
    throw new ApiError(404, "BLACKOUT_NOT_FOUND", "Penutupan tidak ditemukan.");
  }
  await audit(tx, actor, resourceId, "RESOURCE_BLACKOUT_DELETED", {
    blackout_id: rows[0].id,
    starts_at: rows[0].starts_at.toISOString(),
    ends_at: rows[0].ends_at.toISOString(),
    reason: rows[0].reason,
  }, requestId, "bookable_resource");
  return { id: rows[0].id };
}
