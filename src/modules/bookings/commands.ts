import "server-only";

import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createNotification } from "@/modules/notifications/service";
import type {
  bookingDecisionSchema,
  bookingTransitionSchema,
  cancelBookingSchema,
  checkInBookingSchema,
  createBookableResourceSchema,
  createBookingSchema,
} from "@/modules/bookings/schemas";

type CreateBookingInput = z.infer<typeof createBookingSchema>;
type BookingDecisionInput = z.infer<typeof bookingDecisionSchema>;
type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
type CheckInInput = z.infer<typeof checkInBookingSchema>;
type BookingTransitionInput = z.infer<typeof bookingTransitionSchema>;
type CreateResourceInput = z.infer<typeof createBookableResourceSchema>;

type LockedBooking = {
  id: string;
  requester_id: string;
  resource_id: string;
  purpose: string;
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
    select booking.id, booking.requester_id, booking.resource_id, booking.purpose,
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
  if (!resource) throw new ApiError(422, "RESOURCE_UNAVAILABLE", "Resource tidak tersedia.");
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
  await history(tx, actor, booking.id, booking.status, "CHECKED_IN", requestId, "Requester check-in");
  await audit(tx, actor, booking.id, "BOOKING_CHECKED_IN", {}, requestId);
  await notifyBookingAdmins(tx, booking.id, `BOOKING:CHECKED_IN:${booking.id}`, "Pemohon telah check-in", booking.purpose);
  return { id: booking.id, status: "CHECKED_IN", version: booking.version + 1 };
}

export async function transitionBooking(tx: TransactionSql, actor: Actor, bookingId: string, input: BookingTransitionInput, requestId: string) {
  const booking = await lockedBooking(tx, bookingId);
  assertVersion(booking.version, input.expected_version);
  const next = input.action === "COMPLETE" ? "COMPLETED" : "NO_SHOW";
  if (input.action === "COMPLETE" && booking.status !== "CHECKED_IN") throw new ApiError(409, "INVALID_BOOKING_STATE", "Hanya booking CHECKED_IN yang dapat diselesaikan.");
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
  if (!rows[0]) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Resource tidak ditemukan.");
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
    if (inserted.length !== input.feature_ids.length) throw new ApiError(422, "INVALID_FEATURE", "Fitur resource tidak valid.");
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
