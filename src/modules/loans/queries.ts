import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { pageFromParam, toPage, type PageRequest } from "@/lib/http/pagination";
import type { LoanStatus } from "@/modules/loans/domain";
import {
  loanDueSoonWindowHours,
  type LoanDeadlineState,
} from "@/modules/loans/reminder-policy";

export type LoanListFilters = {
  status?: LoanStatus;
  deadline?: LoanDeadlineState;
  evaluatedAt?: Date;
  page?: PageRequest;
};

export type LoanDeadlineSummary = {
  normal: number;
  dueSoon: number;
  overdue: number;
};

export async function listEquipmentTypes(tx: TransactionSql) {
  return tx`
    select equipment_type.id, equipment_type.code, equipment_type.name, equipment_type.description,
      equipment_type.max_loan_days,
      app.equipment_type_available_count(equipment_type.id) as available_count
    from app.equipment_types equipment_type
    where equipment_type.is_active
    order by equipment_type.name
  `;
}

/** Every equipment asset, for the Admin: lendable or not, with its type and home room. */
export async function listEquipmentAssets(tx: TransactionSql) {
  return tx`
    select asset.id, asset.asset_code, asset.name, asset.status, asset.condition, asset.is_active,
      asset.equipment_type_id, equipment_type.name as equipment_type_name, asset.home_room_id
    from app.equipment_assets asset
    join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
    order by equipment_type.name, asset.asset_code
  `;
}

export async function listLoans(tx: TransactionSql, filters: LoanListFilters = {}) {
  const evaluatedAt = filters.evaluatedAt ?? new Date();
  const windowEndsAt = new Date(evaluatedAt.getTime() + loanDueSoonWindowHours * 60 * 60 * 1000);
  const deadline = filters.deadline ?? null;
  const page = filters.page ?? pageFromParam(undefined);

  const rows = await tx<Array<Record<string, unknown> & { total_count: number }>>`
    select loan.id, loan.purpose, loan.needed_from, loan.due_at, loan.status,
      loan.version, loan.created_at, app.display_name(loan.requester_id) as requester_name,
      exists (select 1 from app.loan_return_reports report where report.loan_request_id = loan.id) as return_reported,
      case
        when loan.status <> 'ON_LOAN' then null
        when loan.due_at <= ${evaluatedAt} then 'OVERDUE'
        when loan.due_at <= ${windowEndsAt} then 'DUE_SOON'
        else 'NORMAL'
      end as deadline_state,
      coalesce((
        select string_agg(item.quantity::text || 'x ' || equipment_type.name, ', ' order by equipment_type.name)
        from app.loan_request_items item
        join app.equipment_types equipment_type on equipment_type.id = item.equipment_type_id
        where item.loan_request_id = loan.id
      ), '') as item_summary,
      count(*) over()::int as total_count
    from app.loan_requests loan
    where (${filters.status ?? null}::text is null or loan.status = ${filters.status ?? null})
      and (
        ${deadline}::text is null
        or (${deadline} = 'NORMAL' and loan.status = 'ON_LOAN' and loan.due_at > ${windowEndsAt})
        or (
          ${deadline} = 'DUE_SOON'
          and loan.status = 'ON_LOAN'
          and loan.due_at > ${evaluatedAt}
          and loan.due_at <= ${windowEndsAt}
        )
        or (${deadline} = 'OVERDUE' and loan.status = 'ON_LOAN' and loan.due_at <= ${evaluatedAt})
      )
    order by
      case
        when loan.status = 'ON_LOAN' and loan.due_at <= ${evaluatedAt} then 0
        when loan.status = 'ON_LOAN' and loan.due_at <= ${windowEndsAt} then 1
        else 2
      end,
      case when loan.status = 'ON_LOAN' and loan.due_at <= ${windowEndsAt} then loan.due_at end,
      loan.created_at desc,
      loan.id desc
    limit ${page.page_size} offset ${page.offset}
  `;
  return toPage(rows, page);
}

export async function loanDeadlineSummary(
  tx: TransactionSql,
  evaluatedAt = new Date(),
): Promise<LoanDeadlineSummary> {
  const windowEndsAt = new Date(evaluatedAt.getTime() + loanDueSoonWindowHours * 60 * 60 * 1000);
  const rows = await tx<Array<{ normal: number; due_soon: number; overdue: number }>>`
    select
      count(*) filter (where due_at > ${windowEndsAt})::int as normal,
      count(*) filter (where due_at > ${evaluatedAt} and due_at <= ${windowEndsAt})::int as due_soon,
      count(*) filter (where due_at <= ${evaluatedAt})::int as overdue
    from app.loan_requests
    where status = 'ON_LOAN'
  `;
  const summary = rows[0];
  return {
    normal: Number(summary?.normal ?? 0),
    dueSoon: Number(summary?.due_soon ?? 0),
    overdue: Number(summary?.overdue ?? 0),
  };
}

export async function loanDetail(tx: TransactionSql, loanId: string) {
  const loans = await tx`
    select loan.*, app.display_name(loan.requester_id) as requester_name,
      app.display_name(loan.decided_by) as decided_by_name,
      app.display_name(loan.checked_out_by) as checked_out_by_name,
      app.display_name(loan.returned_by) as returned_by_name
    from app.loan_requests loan
    where loan.id = ${loanId}
    limit 1
  `;
  if (!loans[0]) throw new ApiError(404, "LOAN_NOT_FOUND", "Permintaan peminjaman tidak ditemukan.");
  const [items, allocations, events, issues, availableAssets] = await Promise.all([
    tx`
      select item.id, item.equipment_type_id, item.quantity, equipment_type.code, equipment_type.name,
        equipment_type.max_loan_days
      from app.loan_request_items item
      join app.equipment_types equipment_type on equipment_type.id = item.equipment_type_id
      where item.loan_request_id = ${loanId}
      order by equipment_type.name
    `,
    tx`
      select allocation.id, allocation.asset_id, allocation.status, allocation.checkout_condition,
        allocation.return_condition, allocation.return_notes, allocation.allocated_at, allocation.returned_at,
        asset.asset_code, asset.name as asset_name, asset.condition as current_condition,
        equipment_type.name as equipment_type_name, room.name as room_name, building.name as building_name
      from app.loan_allocations allocation
      join app.equipment_assets asset on asset.id = allocation.asset_id
      join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
      join app.rooms room on room.id = asset.home_room_id
      join app.buildings building on building.id = room.building_id
      where allocation.loan_request_id = ${loanId}
      order by equipment_type.name, asset.asset_code
    `,
    tx`
      select event.id, event.event_type, event.details, event.created_at,
        app.display_name(event.actor_id) as actor_name
      from app.loan_events event
      where event.loan_request_id = ${loanId}
      order by event.created_at, event.id
    `,
    tx`
      select issue.ticket_id, ticket.ticket_number, ticket.title
      from app.loan_issue_tickets issue
      join app.loan_events event on event.id = issue.loan_event_id
      join app.tickets ticket on ticket.id = issue.ticket_id
      where event.loan_request_id = ${loanId}
    `,
    tx`
      select asset.id, asset.asset_code, asset.name, asset.condition, asset.equipment_type_id,
        equipment_type.name as equipment_type_name, room.name as room_name, building.name as building_name
      from app.equipment_assets asset
      join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
      join app.rooms room on room.id = asset.home_room_id
      join app.buildings building on building.id = room.building_id
      where asset.is_active and asset.status = 'AVAILABLE'
        and asset.equipment_type_id in (
          select item.equipment_type_id from app.loan_request_items item where item.loan_request_id = ${loanId}
        )
      order by equipment_type.name, building.name, asset.asset_code
    `,
  ]);
  // The requester's "done" report, with its photos, once they sent it.
  const reports = await tx<Array<{ id: string; notes: string; reported_at: Date; reported_by_name: string }>>`
    select report.id, report.notes, report.reported_at, app.display_name(report.reported_by) as reported_by_name
    from app.loan_return_reports report
    where report.loan_request_id = ${loanId}
  `;
  const returnReport = reports[0] ?? null;
  const returnPhotos = returnReport
    ? await tx<Array<{ id: string; created_at: Date }>>`
        select id, created_at from app.attachments
        where loan_return_report_id = ${returnReport.id} and status = 'LINKED'
        order by created_at
      `
    : [];
  return { loan: loans[0], items, allocations, events, issues, availableAssets, returnReport, returnPhotos };
}
