import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { addCalendarDays, campusDayAndMinutes, isCalendarDay } from "@/lib/format/datetime";
import { ApiError } from "@/lib/http/api-error";
import { notifyTicketStakeholders } from "@/modules/notifications/service";
import type { PriorityTarget, ServiceHoliday } from "@/modules/tickets/targets";

const priorities = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export const priorityTargetsSchema = z.object({
  targets: z.array(z.object({
    priority: z.enum(priorities),
    target_hours: z.number().int().min(1).max(720).nullable(),
    target_working_days: z.number().int().min(1).max(60).nullable(),
  }).refine((target) => (target.target_hours === null) !== (target.target_working_days === null), {
    message: "Isi jam atau hari kerja, salah satu saja.",
  })).length(priorities.length).refine((targets) => new Set(targets.map((target) => target.priority)).size === priorities.length, {
    message: "Setiap prioritas harus diisi tepat sekali.",
  }),
});

export async function listPriorityTargets(tx: TransactionSql): Promise<PriorityTarget[]> {
  return tx<PriorityTarget[]>`
    select priority, target_hours, target_working_days from app.priority_targets
    order by array_position(array['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']::text[], priority::text)
  `;
}

export async function updatePriorityTargets(
  tx: TransactionSql,
  actor: Actor,
  input: z.infer<typeof priorityTargetsSchema>,
  requestId: string,
) {
  for (const target of input.targets) {
    const rows = await tx`
      update app.priority_targets
      set target_hours = ${target.target_hours}, target_working_days = ${target.target_working_days}, updated_by = ${actor.id}
      where priority = ${target.priority}
      returning priority
    `;
    if (!rows[0]) throw new ApiError(404, "PRIORITY_TARGET_NOT_FOUND", "Target prioritas tidak ditemukan.");
  }
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, 'PRIORITY_TARGETS_UPDATED', 'service_settings', 'priority_targets', ${tx.json({ targets: input.targets } as never)}, ${requestId})
  `;
  return listPriorityTargets(tx);
}

export const serviceHolidaySchema = z.object({
  holiday_date: z.string().refine(isCalendarDay, "Pilih tanggal yang valid."),
  name: z.string().trim().min(3).max(120),
});

/**
 * The days an Admin can record as holidays, in campus time: a year back, for
 * reports filed before a late entry and triaged after it, and two years ahead,
 * which still catches a mistyped year.
 */
export function holidayWindow(now = new Date()) {
  const today = campusDayAndMinutes(now).day;
  return { today, earliest: addCalendarDays(today, -365), latest: addCalendarDays(today, 730) };
}

/** Holidays on or after `fromDay`, earliest first. */
export async function listServiceHolidays(tx: TransactionSql, fromDay: string): Promise<ServiceHoliday[]> {
  return tx<ServiceHoliday[]>`
    select to_char(holiday_date, 'YYYY-MM-DD') as holiday_date, name
    from app.service_holidays
    where holiday_date >= ${fromDay}::date
    order by holiday_date
  `;
}

async function auditHoliday(tx: TransactionSql, actor: Actor, action: "SERVICE_HOLIDAY_ADDED" | "SERVICE_HOLIDAY_REMOVED", holiday: ServiceHoliday, requestId: string) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, 'service_settings', ${holiday.holiday_date},
      ${tx.json({ holiday_date: holiday.holiday_date, name: holiday.name })}, ${requestId})
  `;
}

/**
 * Records a campus holiday. Working-day targets computed from now on skip it;
 * due times already on tickets stay as they are (PRD FR-021, BR-023).
 */
export async function addServiceHoliday(
  tx: TransactionSql,
  actor: Actor,
  input: z.infer<typeof serviceHolidaySchema>,
  requestId: string,
  now = new Date(),
): Promise<ServiceHoliday> {
  const allowed = holidayWindow(now);
  if (input.holiday_date < allowed.earliest || input.holiday_date > allowed.latest) {
    const message = "Pilih tanggal paling lama satu tahun ke belakang dan paling jauh dua tahun ke depan.";
    throw new ApiError(422, "HOLIDAY_OUT_OF_RANGE", message, { holiday_date: [message] });
  }
  const rows = await tx<ServiceHoliday[]>`
    insert into app.service_holidays (holiday_date, name, created_by)
    values (${input.holiday_date}::date, ${input.name}, ${actor.id})
    on conflict (holiday_date) do nothing
    returning to_char(holiday_date, 'YYYY-MM-DD') as holiday_date, name
  `;
  if (!rows[0]) {
    const message = "Tanggal ini sudah tercatat sebagai hari libur.";
    throw new ApiError(409, "SERVICE_HOLIDAY_EXISTS", message, { holiday_date: [message] });
  }
  await auditHoliday(tx, actor, "SERVICE_HOLIDAY_ADDED", rows[0], requestId);
  return rows[0];
}

/** Removes a holiday entered by mistake, from today on. One that has passed stays as history. */
export async function removeServiceHoliday(tx: TransactionSql, actor: Actor, day: string, requestId: string, now = new Date()): Promise<ServiceHoliday> {
  const { today } = holidayWindow(now);
  const rows = await tx<ServiceHoliday[]>`
    delete from app.service_holidays
    where holiday_date = ${day}::date and holiday_date >= ${today}::date
    returning to_char(holiday_date, 'YYYY-MM-DD') as holiday_date, name
  `;
  if (!rows[0]) {
    const passed = await tx`select holiday_date from app.service_holidays where holiday_date = ${day}::date`;
    if (passed[0]) throw new ApiError(409, "SERVICE_HOLIDAY_PASSED", "Hari libur yang sudah lewat disimpan sebagai riwayat dan tidak dapat dihapus.");
    throw new ApiError(404, "SERVICE_HOLIDAY_NOT_FOUND", "Hari libur tidak ditemukan.");
  }
  await auditHoliday(tx, actor, "SERVICE_HOLIDAY_REMOVED", rows[0], requestId);
  return rows[0];
}

export const reviseTargetSchema = z.object({
  target_due_at: z.iso.datetime({ offset: true }),
  reason: z.string().trim().min(5).max(500),
  expected_version: z.number().int().positive(),
});

const openStatuses = ["SUBMITTED", "NEED_INFORMATION", "TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING", "RESOLVED"];

/** A coordinator moves one ticket's deadline, with a reason that is audited and sent to the people involved. */
export async function reviseTicketTarget(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: z.infer<typeof reviseTargetSchema>,
  requestId: string,
) {
  const rows = await tx<Array<{ id: string; ticket_number: string; status: string; priority: string | null; version: number; submitted_at: Date; target_due_at: Date | null }>>`
    select id, ticket_number, status, priority, version, submitted_at, target_due_at
    from app.tickets where id = ${ticketId}
    for update
  `;
  const ticket = rows[0];
  if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND", "Laporan tidak ditemukan.");
  if (ticket.version !== input.expected_version) throw new ApiError(409, "VERSION_CONFLICT", "Laporan telah berubah. Muat ulang lalu coba kembali.");
  if (!ticket.priority || !openStatuses.includes(ticket.status)) {
    throw new ApiError(409, "TARGET_REVISION_UNAVAILABLE", "Target hanya dapat diubah untuk laporan terbuka yang sudah ditriage.");
  }
  const dueAt = new Date(input.target_due_at);
  if (dueAt.getTime() <= ticket.submitted_at.getTime()) {
    throw new ApiError(422, "INVALID_TARGET", "Target selesai harus setelah waktu laporan dikirim.", { target_due_at: ["Target selesai harus setelah waktu laporan dikirim."] });
  }
  const updated = await tx<Array<{ version: number }>>`
    update app.tickets
    set target_due_at = ${dueAt}, target_basis = 'Direvisi Koordinator', version = version + 1
    where id = ${ticketId}
    returning version
  `;
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticketId}, 'TICKET_TARGET_REVISED', 'ticket', ${ticketId},
      ${tx.json({ from: ticket.target_due_at?.toISOString() ?? null, to: dueAt.toISOString(), reason: input.reason })}, ${requestId})
  `;
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:TARGET:${requestId}`,
    title: `Target penyelesaian ${ticket.ticket_number} diubah`,
    body: input.reason,
    includeReporter: true,
    includeTechnician: true,
  });
  return { id: ticketId, target_due_at: dueAt, version: updated[0].version };
}
