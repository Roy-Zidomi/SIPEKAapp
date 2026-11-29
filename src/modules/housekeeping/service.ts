import "server-only";

import { database } from "@/lib/db/client";
import type { TransactionSql } from "@/lib/db/transaction";
import {
  cleanupAttachments,
  storageRemover,
  type AttachmentCleanupResult,
  type RemoveStorageObjects,
} from "@/modules/attachments/cleanup";
import { emailStaleAfterHours } from "@/modules/notifications/email-settings";
import { createNotification } from "@/modules/notifications/service";

// The job runs as the database owner without an actor. The transition triggers
// accept actor-less updates only for the closing moves made here, and history,
// loan event and audit rows carry a null actor, shown to users as "Sistem".

export const retentionDays = {
  readNotifications: 180,
  finishedPushDeliveries: 30,
  endedPushSubscriptions: 30,
  finishedEmailDeliveries: 30,
} as const;

export type BookingClosureResult = { expired: number; no_show: number; completed: number };
export type LoanClosureResult = { expired_pending: number; expired_unclaimed: number; assets_released: number };
export type RetentionResult = {
  idempotency_keys: number;
  rate_limit_buckets: number;
  notifications: number;
  push_deliveries: number;
  push_subscriptions: number;
  email_deliveries_expired: number;
  email_deliveries: number;
};
export type HousekeepingResult = {
  evaluated_at: string;
  bookings: BookingClosureResult;
  loans: LoanClosureResult;
  attachments: AttachmentCleanupResult;
  retention: RetentionResult;
};

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

async function audit(tx: TransactionSql, action: string, resourceType: string, resourceId: string, changes: object, requestId: string) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (null, ${action}, ${resourceType}, ${resourceId}, ${tx.json({ ...changes, automated: true } as never)}, ${requestId})
  `;
}

async function bookingHistory(tx: TransactionSql, bookingId: string, from: string, to: string, reason: string, requestId: string) {
  await tx`
    insert into app.booking_histories (booking_id, changed_by, from_status, to_status, reason, request_id)
    values (${bookingId}, null, ${from}, ${to}, ${reason}, ${requestId})
  `;
}

export async function closeStaleBookings(tx: TransactionSql, now: Date, requestId: string): Promise<BookingClosureResult> {
  const pending = await tx<Array<{ id: string; requester_id: string; resource_name: string }>>`
    select booking.id, booking.requester_id, resource.name as resource_name
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    where booking.status = 'PENDING_APPROVAL' and booking.starts_at <= ${now}
    order by booking.starts_at, booking.id
    for update of booking skip locked
  `;
  for (const booking of pending) {
    await tx`update app.bookings set status = 'EXPIRED', version = version + 1 where id = ${booking.id}`;
    await bookingHistory(tx, booking.id, "PENDING_APPROVAL", "EXPIRED", "Belum diputuskan sampai waktu mulai.", requestId);
    await audit(tx, "BOOKING_EXPIRED", "booking", booking.id, { from: "PENDING_APPROVAL" }, requestId);
    await createNotification(tx, {
      recipientId: booking.requester_id,
      type: "BOOKING_DECISION",
      resourceType: "BOOKING",
      resourceId: booking.id,
      eventKey: `BOOKING:EXPIRED:${booking.id}`,
      title: "Booking kedaluwarsa",
      body: `Permintaan ${booking.resource_name} belum diputuskan Admin sampai waktu mulai. Ajukan ulang bila masih dibutuhkan.`,
      actionUrl: `/app/bookings/${booking.id}`,
    });
  }

  // Same rule as the Admin's manual action: the check-in window has closed.
  const missed = await tx<Array<{ id: string; requester_id: string; resource_name: string }>>`
    select booking.id, booking.requester_id, resource.name as resource_name
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    where booking.status = 'APPROVED'
      and booking.starts_at + resource.check_in_after_minutes * interval '1 minute' < ${now}
    order by booking.starts_at, booking.id
    for update of booking skip locked
  `;
  for (const booking of missed) {
    await tx`
      update app.bookings set status = 'NO_SHOW', completed_at = clock_timestamp(), version = version + 1
      where id = ${booking.id}
    `;
    await bookingHistory(tx, booking.id, "APPROVED", "NO_SHOW", "Tidak check-in dalam jendela waktu.", requestId);
    await audit(tx, "BOOKING_MARK_NO_SHOW", "booking", booking.id, { from: "APPROVED" }, requestId);
    await createNotification(tx, {
      recipientId: booking.requester_id,
      type: "BOOKING_DECISION",
      resourceType: "BOOKING",
      resourceId: booking.id,
      eventKey: `BOOKING:NO_SHOW:${booking.id}`,
      title: "Booking ditandai tidak hadir",
      body: `Tidak ada check-in untuk ${booking.resource_name} dalam jendela waktu penggunaan.`,
      actionUrl: `/app/bookings/${booking.id}`,
    });
  }

  const finished = await tx<Array<{ id: string }>>`
    select id from app.bookings
    where status = 'CHECKED_IN' and ends_at <= ${now}
    order by ends_at, id
    for update skip locked
  `;
  for (const booking of finished) {
    await tx`
      update app.bookings set status = 'COMPLETED', completed_at = ends_at, version = version + 1
      where id = ${booking.id}
    `;
    await bookingHistory(tx, booking.id, "CHECKED_IN", "COMPLETED", "Selesai otomatis setelah waktu penggunaan berakhir.", requestId);
    await audit(tx, "BOOKING_COMPLETE", "booking", booking.id, { from: "CHECKED_IN" }, requestId);
  }

  return { expired: pending.length, no_show: missed.length, completed: finished.length };
}

async function loanExpiredEvent(tx: TransactionSql, loanId: string, details: object, requestId: string) {
  await tx`
    insert into app.loan_events (loan_request_id, actor_id, event_type, details, request_id)
    values (${loanId}, null, 'EXPIRED', ${tx.json(details as never)}, ${requestId})
  `;
}

export async function closeStaleLoans(tx: TransactionSql, now: Date, requestId: string): Promise<LoanClosureResult> {
  // Approval is refused once the return deadline has passed, so the request can only wait.
  const pending = await tx<Array<{ id: string; requester_id: string }>>`
    select id, requester_id from app.loan_requests
    where status = 'PENDING_APPROVAL' and due_at <= ${now}
    order by due_at, id
    for update skip locked
  `;
  for (const loan of pending) {
    await tx`update app.loan_requests set status = 'EXPIRED', version = version + 1 where id = ${loan.id}`;
    await loanExpiredEvent(tx, loan.id, { from: "PENDING_APPROVAL" }, requestId);
    await audit(tx, "LOAN_EXPIRED", "loan", loan.id, { from: "PENDING_APPROVAL" }, requestId);
    await createNotification(tx, {
      recipientId: loan.requester_id,
      type: "LOAN_UPDATE",
      resourceType: "LOAN",
      resourceId: loan.id,
      eventKey: `LOAN:EXPIRED:${loan.id}`,
      title: "Permintaan peminjaman kedaluwarsa",
      body: "Permintaan belum diputuskan Admin sampai batas pengembalian. Ajukan ulang bila alat masih dibutuhkan.",
      actionUrl: `/app/loans/${loan.id}`,
    });
  }

  // Approved but never picked up: release the reserved assets for other borrowers.
  const unclaimed = await tx<Array<{ id: string; requester_id: string }>>`
    select id, requester_id from app.loan_requests
    where status = 'APPROVED' and due_at <= ${now}
    order by due_at, id
    for update skip locked
  `;
  const admins = unclaimed.length
    ? await tx<Array<{ id: string }>>`select user_id as id from app.active_user_ids_for_role('ADMIN')`
    : [];
  let assetsReleased = 0;
  for (const loan of unclaimed) {
    const allocations = await tx<Array<{ asset_id: string }>>`
      update app.loan_allocations set status = 'CANCELLED'
      where loan_request_id = ${loan.id} and status = 'ACTIVE'
      returning asset_id
    `;
    if (allocations.length) {
      const released = await tx`
        update app.equipment_assets set status = 'AVAILABLE'
        where id in ${tx(allocations.map((item) => item.asset_id))} and status = 'RESERVED'
      `;
      assetsReleased += released.count;
    }
    await tx`update app.loan_requests set status = 'EXPIRED', version = version + 1 where id = ${loan.id}`;
    await loanExpiredEvent(tx, loan.id, { from: "APPROVED", released_asset_count: allocations.length }, requestId);
    await audit(tx, "LOAN_EXPIRED", "loan", loan.id, { from: "APPROVED", released_asset_count: allocations.length }, requestId);
    const message = {
      type: "LOAN_UPDATE" as const,
      resourceType: "LOAN" as const,
      resourceId: loan.id,
      eventKey: `LOAN:EXPIRED:${loan.id}`,
      actionUrl: `/app/loans/${loan.id}`,
    };
    await createNotification(tx, {
      ...message,
      recipientId: loan.requester_id,
      title: "Peminjaman berakhir tanpa serah terima",
      body: "Alat tidak diambil sampai batas pengembalian, sehingga alokasinya dilepas. Ajukan ulang bila masih dibutuhkan.",
    });
    for (const admin of admins) {
      await createNotification(tx, {
        ...message,
        recipientId: admin.id,
        title: "Alokasi alat dilepas otomatis",
        body: `${allocations.length} aset kembali tersedia karena peminjaman tidak diambil sampai batas pengembalian.`,
      });
    }
  }

  return { expired_pending: pending.length, expired_unclaimed: unclaimed.length, assets_released: assetsReleased };
}

export async function pruneExpiredRecords(tx: TransactionSql, now: Date): Promise<RetentionResult> {
  const idempotencyKeys = await tx`delete from app.idempotency_keys where expires_at <= ${now}`;
  const rateLimitBuckets = await tx`delete from app.rate_limit_buckets where expires_at <= ${now}`;
  const notifications = await tx`
    delete from app.notifications
    where is_read and read_at < ${daysBefore(now, retentionDays.readNotifications)}
  `;
  const pushDeliveries = await tx`
    delete from app.push_deliveries
    where status in ('DELIVERED', 'FAILED') and created_at < ${daysBefore(now, retentionDays.finishedPushDeliveries)}
  `;
  const subscriptionCutoff = daysBefore(now, retentionDays.endedPushSubscriptions);
  const pushSubscriptions = await tx`
    delete from app.push_subscriptions
    where revoked_at < ${subscriptionCutoff} or expires_at < ${subscriptionCutoff}
  `;
  // Email copies that could not go out in time, for example while SMTP was not
  // configured, are dropped rather than sent days late; the inbox keeps them.
  const expiredEmails = await tx`
    update app.email_deliveries
    set status = 'SKIPPED', claimed_at = null, last_error = 'Expired before it could be sent'
    where status in ('PENDING', 'PROCESSING')
      and created_at < ${new Date(now.getTime() - emailStaleAfterHours * 3_600_000)}
  `;
  const emailDeliveries = await tx`
    delete from app.email_deliveries
    where status in ('SENT', 'FAILED', 'SKIPPED') and created_at < ${daysBefore(now, retentionDays.finishedEmailDeliveries)}
  `;
  return {
    idempotency_keys: idempotencyKeys.count,
    rate_limit_buckets: rateLimitBuckets.count,
    notifications: notifications.count,
    push_deliveries: pushDeliveries.count,
    push_subscriptions: pushSubscriptions.count,
    email_deliveries_expired: expiredEmails.count,
    email_deliveries: emailDeliveries.count,
  };
}

/** Each step commits on its own so one failing step does not undo the others. */
export async function runHousekeepingJob(
  requestId: string,
  { now = new Date(), removeObjects = storageRemover() }: { now?: Date; removeObjects?: RemoveStorageObjects } = {},
): Promise<HousekeepingResult> {
  const sql = database();
  const bookings = await sql.begin((tx) => closeStaleBookings(tx, now, requestId)) as BookingClosureResult;
  const loans = await sql.begin((tx) => closeStaleLoans(tx, now, requestId)) as LoanClosureResult;
  const attachments = await sql.begin((tx) => cleanupAttachments(tx, removeObjects, { now })) as AttachmentCleanupResult;
  const retention = await sql.begin((tx) => pruneExpiredRecords(tx, now)) as RetentionResult;
  return { evaluated_at: now.toISOString(), bookings, loans, attachments, retention };
}
