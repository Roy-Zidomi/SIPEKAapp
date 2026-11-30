import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { assetConditionLabels, labelOf, loanStatusLabels, priorityLabels, roleLabels, ticketStatusLabels } from "@/lib/labels";
import { actionsInCategory, activityCategories, activityCategory, activityLabel, activityResourceLabel, type ActivityCategory } from "@/modules/audit/catalog";
import { bookingStatusLabels } from "@/modules/bookings/domain";
import { exportDatasets, type ExportDataset } from "@/modules/exports/catalog";
import type { ExportPeriod } from "@/modules/exports/period";

/** Rows per export; larger periods are refused with a request to narrow them, never cut silently. */
export const exportRowLimit = 20_000;

export type ExportTable = { header: readonly string[]; rows: unknown[][] };

const ticketOriginLabels: Record<string, string> = {
  USER: "Pelapor",
  READINESS: "Pemeriksaan kesiapan",
  LOAN: "Pengembalian alat rusak",
};

function withinLimit<T>(rows: T[]): T[] {
  if (rows.length > exportRowLimit) {
    throw new ApiError(422, "EXPORT_TOO_LARGE", `Data pada rentang ini lebih dari ${exportRowLimit.toLocaleString("id-ID")} baris. Persempit rentang tanggal lalu ekspor per bagian.`);
  }
  return rows;
}

function handlerName(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== "object") return "";
  const value = snapshot as { type?: string; technician_name?: string | null; vendor_name?: string | null };
  if (value.type === "EXTERNAL") return [value.vendor_name, value.technician_name].filter(Boolean).join(" / ");
  return value.technician_name ?? "";
}

function targetOutcome(status: string, target: Date | null, closedAt: Date | null, now: Date): string {
  if (!target) return "";
  if (status === "CLOSED" && closedAt) return closedAt <= target ? "Tepat waktu" : "Terlambat";
  if (status === "REJECTED" || status === "CANCELLED") return "Tidak dinilai";
  return now > target ? "Melewati target" : "Berjalan";
}

async function ticketRows(tx: TransactionSql, period: ExportPeriod, now: Date) {
  const rows = withinLimit(await tx<Array<{
    ticket_number: string; title: string; domain_name: string; category_name: string | null; priority: string | null;
    status: string; origin_type: string; building_name: string | null; room_name: string | null; reporter_name: string | null;
    submitted_at: Date; first_triaged_at: Date | null; first_started_at: Date | null; closed_at: Date | null;
    terminated_at: Date | null; target_due_at: Date | null; handler: unknown; followers: number; rating: number | null;
    duplicate_of_number: string | null; duplicates: number;
  }>>`
    select ticket.ticket_number, ticket.title, domain.name as domain_name, category.name as category_name,
      ticket.priority, ticket.status, ticket.origin_type,
      ticket.location_snapshot #>> '{building,name}' as building_name,
      ticket.location_snapshot #>> '{room,name}' as room_name,
      app.display_name(ticket.reporter_id) as reporter_name,
      ticket.submitted_at, ticket.first_triaged_at, ticket.first_started_at, ticket.closed_at, ticket.terminated_at,
      ticket.target_due_at,
      (
        select assignment.handler_snapshot from app.ticket_assignments assignment
        where assignment.ticket_id = ticket.id
        order by assignment.assigned_at desc, assignment.id desc
        limit 1
      ) as handler,
      (select count(*)::int from app.ticket_followers follower where follower.ticket_id = ticket.id) as followers,
      (select feedback.rating from app.ticket_feedback feedback where feedback.ticket_id = ticket.id) as rating,
      main.ticket_number as duplicate_of_number,
      (select count(*)::int from app.tickets repeat_ticket where repeat_ticket.duplicate_of_ticket_id = ticket.id) as duplicates
    from app.tickets ticket
    join app.service_domains domain on domain.id = ticket.service_domain_id
    left join app.ticket_categories category on category.id = ticket.category_id
    left join app.tickets main on main.id = ticket.duplicate_of_ticket_id
    where ticket.submitted_at >= ${period.startsAt}::timestamptz and ticket.submitted_at < ${period.endsAt}::timestamptz
    order by ticket.submitted_at, ticket.id
    limit ${exportRowLimit + 1}
  `);
  return rows.map((row) => [
    row.ticket_number, row.title, row.domain_name, row.category_name, row.priority ? labelOf(priorityLabels, row.priority) : null,
    labelOf(ticketStatusLabels, row.status), labelOf(ticketOriginLabels, row.origin_type), row.building_name, row.room_name,
    row.reporter_name, row.submitted_at, row.first_triaged_at, row.first_started_at, row.closed_at,
    row.status === "CLOSED" ? null : row.terminated_at, row.target_due_at,
    targetOutcome(row.status, row.target_due_at, row.closed_at, now), handlerName(row.handler), row.followers, row.rating,
    row.duplicate_of_number, row.duplicates,
  ]);
}

async function bookingRows(tx: TransactionSql, period: ExportPeriod) {
  const rows = withinLimit(await tx<Array<{
    resource_code: string; resource_name: string; building_name: string; requester_name: string | null; purpose: string;
    participant_count: number; starts_at: Date; ends_at: Date; duration_minutes: number; status: string;
    decided_by_name: string | null; decided_at: Date | null; decision_reason: string | null; cancelled_by_name: string | null;
    cancellation_reason: string | null; checked_in_at: Date | null; completed_at: Date | null; created_at: Date;
  }>>`
    select resource.code as resource_code, resource.name as resource_name, building.name as building_name,
      app.display_name(booking.requester_id) as requester_name, booking.purpose, booking.participant_count,
      booking.starts_at, booking.ends_at, round(extract(epoch from booking.ends_at - booking.starts_at) / 60)::int as duration_minutes,
      booking.status, app.display_name(booking.decided_by) as decided_by_name, booking.decided_at, booking.decision_reason,
      app.display_name(booking.cancelled_by) as cancelled_by_name, booking.cancellation_reason,
      booking.checked_in_at, booking.completed_at, booking.created_at
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    join app.rooms room on room.id = resource.room_id
    join app.buildings building on building.id = room.building_id
    where booking.starts_at >= ${period.startsAt}::timestamptz and booking.starts_at < ${period.endsAt}::timestamptz
    order by booking.starts_at, booking.id
    limit ${exportRowLimit + 1}
  `);
  return rows.map((row) => [
    row.resource_code, row.resource_name, row.building_name, row.requester_name, row.purpose, row.participant_count,
    row.starts_at, row.ends_at, row.duration_minutes, labelOf(bookingStatusLabels, row.status), row.decided_by_name,
    row.decided_at, row.decision_reason, row.cancelled_by_name, row.cancellation_reason, row.checked_in_at,
    row.completed_at, row.created_at,
  ]);
}

function lateness(status: string, dueAt: Date, returnedAt: Date | null, now: Date): string {
  if (returnedAt) return returnedAt > dueAt ? "Ya" : "Tidak";
  if (status === "ON_LOAN") return now > dueAt ? "Ya, belum kembali" : "Belum jatuh tempo";
  return "";
}

async function loanRows(tx: TransactionSql, period: ExportPeriod, now: Date) {
  const rows = withinLimit(await tx<Array<{
    id: string; requester_name: string | null; purpose: string; needed_from: Date; due_at: Date; status: string;
    decided_by_name: string | null; decided_at: Date | null; decision_reason: string | null; checked_out_at: Date | null;
    returned_at: Date | null; created_at: Date; items: string | null; assets: string | null;
    returned: Array<{ code: string; condition: string }> | null;
  }>>`
    select loan.id, app.display_name(loan.requester_id) as requester_name, loan.purpose, loan.needed_from, loan.due_at,
      loan.status, app.display_name(loan.decided_by) as decided_by_name, loan.decided_at, loan.decision_reason,
      loan.checked_out_at, loan.returned_at, loan.created_at,
      (
        select string_agg(equipment_type.name || ' x' || item.quantity, '; ' order by equipment_type.name)
        from app.loan_request_items item
        join app.equipment_types equipment_type on equipment_type.id = item.equipment_type_id
        where item.loan_request_id = loan.id
      ) as items,
      (
        select string_agg(asset.asset_code, ', ' order by asset.asset_code)
        from app.loan_allocations allocation
        join app.equipment_assets asset on asset.id = allocation.asset_id
        where allocation.loan_request_id = loan.id and allocation.status <> 'CANCELLED'
      ) as assets,
      (
        select jsonb_agg(jsonb_build_object('code', asset.asset_code, 'condition', allocation.return_condition) order by asset.asset_code)
        from app.loan_allocations allocation
        join app.equipment_assets asset on asset.id = allocation.asset_id
        where allocation.loan_request_id = loan.id and allocation.status = 'RETURNED'
      ) as returned
    from app.loan_requests loan
    where loan.needed_from >= ${period.startsAt}::timestamptz and loan.needed_from < ${period.endsAt}::timestamptz
    order by loan.needed_from, loan.id
    limit ${exportRowLimit + 1}
  `);
  return rows.map((row) => [
    // The whole id: it matches the loan's page and the activity log, and stays text in a spreadsheet.
    row.id, row.requester_name, row.purpose, row.items, row.assets, row.needed_from, row.due_at,
    labelOf(loanStatusLabels, row.status), row.decided_by_name, row.decided_at, row.decision_reason, row.checked_out_at,
    row.returned_at, lateness(row.status, row.due_at, row.returned_at, now),
    (row.returned ?? []).map((asset) => `${asset.code}: ${labelOf(assetConditionLabels, asset.condition)}`).join("; "),
    row.created_at,
  ]);
}

async function activityRows(tx: TransactionSql, period: ExportPeriod, category: ActivityCategory | undefined) {
  const actions = category ? actionsInCategory(category) : null;
  const rows = withinLimit(await tx<Array<{
    created_at: Date; actor_name: string | null; actor_role: string | null; action: string; resource_type: string;
    resource_id: string; safe_changes: Record<string, unknown>; request_id: string;
  }>>`
    select log.created_at,
      case when log.actor_id is null then null else app.display_name(log.actor_id) end as actor_name,
      role.code as actor_role, log.action, log.resource_type, log.resource_id, log.safe_changes, log.request_id
    from app.activity_logs log
    left join app.users actor on actor.id = log.actor_id
    left join app.roles role on role.id = actor.role_id
    where log.created_at >= ${period.startsAt}::timestamptz and log.created_at < ${period.endsAt}::timestamptz
      and (${actions}::text[] is null or log.action = any(${actions}::text[]))
    order by log.created_at, log.id
    limit ${exportRowLimit + 1}
  `);
  return rows.map((row) => {
    const rowCategory = activityCategory(row.action);
    return [
      row.created_at, row.actor_name ?? "Sistem", row.actor_role ? labelOf(roleLabels, row.actor_role) : "Proses otomatis",
      rowCategory ? activityCategories[rowCategory] : "", activityLabel(row.action), row.action,
      activityResourceLabel(row.resource_type), row.resource_id,
      Object.keys(row.safe_changes ?? {}).length ? JSON.stringify(row.safe_changes) : "", row.request_id,
    ];
  });
}

/** One export as a header and rows, read through the actor's RLS. */
export async function loadExport(
  tx: TransactionSql,
  dataset: ExportDataset,
  period: ExportPeriod,
  options: { category?: ActivityCategory; now?: Date } = {},
): Promise<ExportTable> {
  const now = options.now ?? new Date();
  const header = exportDatasets[dataset].columns;
  switch (dataset) {
    case "tickets": return { header, rows: await ticketRows(tx, period, now) };
    case "bookings": return { header, rows: await bookingRows(tx, period) };
    case "loans": return { header, rows: await loanRows(tx, period, now) };
    case "activity": return { header, rows: await activityRows(tx, period, options.category) };
  }
}
