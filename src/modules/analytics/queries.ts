import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { campusTimeZone } from "@/lib/format/datetime";
import type { AnalyticsPeriod, CountItem, DailyPoint } from "@/modules/analytics/domain";


export type TicketAnalytics = {
  received: number;
  closed: number;
  rejectedOrCancelled: number;
  medianTriageHours: number | null;
  medianResolutionHours: number | null;
  firstPassAcceptance: number | null;
  backlog: CountItem[];
  openByPriority: CountItem[];
  daily: DailyPoint[];
  byCategory: CountItem[];
  byBuilding: CountItem[];
  technicianLoad: Array<{ id: string; label: string; active: number; waiting: number }>;
  onTimeRate: number | null;
  overdueOpen: number;
  satisfaction: { average: number | null; total: number; distribution: CountItem[] };
};

const openStatuses = ["SUBMITTED", "NEED_INFORMATION", "TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING", "RESOLVED"];

function since(now: Date, days: number) {
  return new Date(now.getTime() - days * 86_400_000);
}

function hours(value: unknown) {
  return value === null || value === undefined ? null : Math.round(Number(value) * 10) / 10;
}

/**
 * Ticket flow for the coordinator: what came in and went out during the
 * period, how long triage and resolution took (medians, so one stuck ticket
 * does not distort them), and where the open work sits now.
 */
export async function ticketAnalytics(tx: TransactionSql, days: AnalyticsPeriod, now = new Date()): Promise<TicketAnalytics> {
  const from = since(now, days);
  const [summary] = await tx<Array<{
    received: number; closed: number; rejected_or_cancelled: number;
    median_triage_hours: string | null; median_resolution_hours: string | null; first_pass_acceptance: string | null;
  }>>`
    select
      count(*) filter (where submitted_at >= ${from})::int as received,
      count(*) filter (where closed_at >= ${from})::int as closed,
      count(*) filter (where status in ('REJECTED', 'CANCELLED') and terminated_at >= ${from})::int as rejected_or_cancelled,
      percentile_cont(0.5) within group (order by extract(epoch from first_triaged_at - submitted_at) / 3600)
        filter (where first_triaged_at >= ${from}) as median_triage_hours,
      percentile_cont(0.5) within group (order by extract(epoch from closed_at - submitted_at) / 3600)
        filter (where closed_at >= ${from}) as median_resolution_hours,
      (
        select avg(case when first_verification.decision = 'ACCEPTED' then 1.0 else 0.0 end)
        from (
          select distinct on (resolution.ticket_id) verification.decision
          from app.verifications verification
          join app.resolutions resolution on resolution.id = verification.resolution_id
          where verification.verified_at >= ${from}
          order by resolution.ticket_id, verification.verified_at
        ) first_verification
      ) as first_pass_acceptance
    from app.tickets
  `;

  const backlog = await tx<Array<{ status: string; total: number }>>`
    select status, count(*)::int as total from app.tickets
    where status in ${tx(openStatuses)}
    group by status
  `;
  const priorities = await tx<Array<{ priority: string | null; total: number }>>`
    select priority, count(*)::int as total from app.tickets
    where status in ${tx(openStatuses)}
    group by priority
  `;
  const daily = await tx<Array<{ day: string; received: number; closed: number }>>`
    with days as (
      select generate_series(
        (${from}::timestamptz at time zone ${campusTimeZone})::date + 1,
        (${now}::timestamptz at time zone ${campusTimeZone})::date,
        interval '1 day'
      )::date as day
    )
    select to_char(days.day, 'YYYY-MM-DD') as day,
      (select count(*)::int from app.tickets ticket where (ticket.submitted_at at time zone ${campusTimeZone})::date = days.day) as received,
      (select count(*)::int from app.tickets ticket where (ticket.closed_at at time zone ${campusTimeZone})::date = days.day) as closed
    from days
    order by days.day
  `;
  const byCategory = await tx<Array<{ label: string; total: number }>>`
    select coalesce(category.name, 'Belum ditriage') as label, count(*)::int as total
    from app.tickets ticket
    left join app.ticket_categories category on category.id = ticket.category_id
    where ticket.submitted_at >= ${from}
    group by 1 order by 2 desc, 1 limit 6
  `;
  const byBuilding = await tx<Array<{ label: string; total: number }>>`
    select building.name as label, count(*)::int as total
    from app.tickets ticket
    join app.rooms room on room.id = ticket.room_id
    join app.buildings building on building.id = room.building_id
    where ticket.submitted_at >= ${from}
    group by 1 order by 2 desc, 1 limit 6
  `;
  const [targets] = await tx<Array<{ closed_with_target: number; closed_on_time: number; overdue_open: number }>>`
    select
      count(*) filter (where closed_at >= ${from} and priority is not null)::int as closed_with_target,
      count(*) filter (where closed_at >= ${from} and priority is not null and closed_at <= target_due_at)::int as closed_on_time,
      count(*) filter (where status in ${tx(openStatuses)} and target_due_at < clock_timestamp())::int as overdue_open
    from app.tickets
  `;
  const ratings = await tx<Array<{ rating: number; total: number }>>`
    select rating, count(*)::int as total from app.ticket_feedback
    where created_at >= ${from}
    group by rating
  `;
  // Keyed by id: two technicians can share a display name.
  const technicianLoad = await tx<Array<{ id: string; label: string; active: number; waiting: number }>>`
    select technician.id, technician.name as label,
      count(*)::int as active,
      count(*) filter (where ticket.status = 'WAITING')::int as waiting
    from app.ticket_assignments assignment
    join app.technicians technician on technician.id = assignment.internal_technician_id
    join app.tickets ticket on ticket.id = assignment.ticket_id
    where assignment.status = 'ACTIVE' and ticket.status in ('ASSIGNED', 'IN_PROGRESS', 'WAITING')
    group by technician.id, technician.name
    order by active desc, label
    limit 8
  `;

  const priorityOrder = ["CRITICAL", "HIGH", "MEDIUM", "LOW", null];
  return {
    received: summary.received,
    closed: summary.closed,
    rejectedOrCancelled: summary.rejected_or_cancelled,
    medianTriageHours: hours(summary.median_triage_hours),
    medianResolutionHours: hours(summary.median_resolution_hours),
    firstPassAcceptance: summary.first_pass_acceptance === null ? null : Number(summary.first_pass_acceptance),
    backlog: openStatuses
      .map((status) => ({ label: status, value: backlog.find((row) => row.status === status)?.total ?? 0 }))
      .filter((item) => item.value > 0),
    openByPriority: priorityOrder
      .map((priority) => ({ label: priority ?? "UNSET", value: priorities.find((row) => row.priority === priority)?.total ?? 0 }))
      .filter((item) => item.value > 0),
    daily: daily.map((row) => ({ day: row.day, first: row.received, second: row.closed })),
    byCategory: byCategory.map((row) => ({ label: row.label, value: row.total })),
    byBuilding: byBuilding.map((row) => ({ label: row.label, value: row.total })),
    technicianLoad,
    onTimeRate: targets.closed_with_target ? targets.closed_on_time / targets.closed_with_target : null,
    overdueOpen: targets.overdue_open,
    satisfaction: satisfactionSummary(ratings),
  };
}

function satisfactionSummary(ratings: Array<{ rating: number; total: number }>) {
  const total = ratings.reduce((sum, row) => sum + row.total, 0);
  const average = total ? ratings.reduce((sum, row) => sum + row.rating * row.total, 0) / total : null;
  return {
    average: average === null ? null : Math.round(average * 10) / 10,
    total,
    distribution: [5, 4, 3, 2, 1].map((rating) => ({ label: String(rating), value: ratings.find((row) => row.rating === rating)?.total ?? 0 })),
  };
}

export type ServiceAnalytics = {
  bookings: { submitted: number; approved: number; rejected: number; expired: number; noShow: number; completed: number };
  approvalRate: number | null;
  noShowRate: number | null;
  topResources: CountItem[];
  loans: { submitted: number; approved: number; expired: number; returnedWithIssue: number; returned: number };
  topEquipment: CountItem[];
  assets: CountItem[];
  daily: DailyPoint[];
};

/** Booking and loan use for the Admin, who runs those services. */
export async function serviceAnalytics(tx: TransactionSql, days: AnalyticsPeriod, now = new Date()): Promise<ServiceAnalytics> {
  const from = since(now, days);
  const [bookings] = await tx<Array<{
    submitted: number; approved: number; rejected: number; expired: number; no_show: number; completed: number;
  }>>`
    select
      count(*) filter (where created_at >= ${from})::int as submitted,
      count(*) filter (where decided_at >= ${from} and status in ('APPROVED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW'))::int as approved,
      count(*) filter (where decided_at >= ${from} and status = 'REJECTED')::int as rejected,
      count(*) filter (where status = 'EXPIRED' and starts_at >= ${from})::int as expired,
      count(*) filter (where status = 'NO_SHOW' and completed_at >= ${from})::int as no_show,
      count(*) filter (where status = 'COMPLETED' and completed_at >= ${from})::int as completed
    from app.bookings
  `;
  const topResources = await tx<Array<{ label: string; hours: string }>>`
    select resource.name as label, sum(extract(epoch from booking.ends_at - booking.starts_at) / 3600) as hours
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    where booking.status in ('APPROVED', 'CHECKED_IN', 'COMPLETED') and booking.starts_at >= ${from} and booking.starts_at < ${now}
    group by resource.id, resource.name
    order by 2 desc, 1
    limit 6
  `;
  const [loans] = await tx<Array<{ submitted: number; approved: number; expired: number; returned_with_issue: number; returned: number }>>`
    select
      count(*) filter (where created_at >= ${from})::int as submitted,
      count(*) filter (where decided_at >= ${from} and status in ('APPROVED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE'))::int as approved,
      count(*) filter (where status = 'EXPIRED' and updated_at >= ${from})::int as expired,
      count(*) filter (where status = 'RETURNED_WITH_ISSUE' and returned_at >= ${from})::int as returned_with_issue,
      count(*) filter (where status in ('RETURNED', 'RETURNED_WITH_ISSUE') and returned_at >= ${from})::int as returned
    from app.loan_requests
  `;
  const topEquipment = await tx<Array<{ label: string; total: number }>>`
    select equipment_type.name as label, sum(item.quantity)::int as total
    from app.loan_request_items item
    join app.loan_requests loan on loan.id = item.loan_request_id
    join app.equipment_types equipment_type on equipment_type.id = item.equipment_type_id
    where loan.created_at >= ${from}
    group by equipment_type.id, equipment_type.name
    order by 2 desc, 1
    limit 6
  `;
  const assets = await tx<Array<{ status: string; total: number }>>`
    select status, count(*)::int as total from app.equipment_assets
    where status <> 'RETIRED'
    group by status
  `;
  const daily = await tx<Array<{ day: string; bookings: number; loans: number }>>`
    with days as (
      select generate_series(
        (${from}::timestamptz at time zone ${campusTimeZone})::date + 1,
        (${now}::timestamptz at time zone ${campusTimeZone})::date,
        interval '1 day'
      )::date as day
    )
    select to_char(days.day, 'YYYY-MM-DD') as day,
      (select count(*)::int from app.bookings booking where (booking.created_at at time zone ${campusTimeZone})::date = days.day) as bookings,
      (select count(*)::int from app.loan_requests loan where (loan.created_at at time zone ${campusTimeZone})::date = days.day) as loans
    from days
    order by days.day
  `;

  const decided = bookings.approved + bookings.rejected;
  const attended = bookings.completed + bookings.no_show;
  const assetOrder = ["AVAILABLE", "RESERVED", "ON_LOAN", "MAINTENANCE"];
  return {
    bookings: {
      submitted: bookings.submitted,
      approved: bookings.approved,
      rejected: bookings.rejected,
      expired: bookings.expired,
      noShow: bookings.no_show,
      completed: bookings.completed,
    },
    approvalRate: decided ? bookings.approved / decided : null,
    noShowRate: attended ? bookings.no_show / attended : null,
    topResources: topResources.map((row) => ({ label: row.label, value: Math.round(Number(row.hours) * 10) / 10 })),
    loans: {
      submitted: loans.submitted,
      approved: loans.approved,
      expired: loans.expired,
      returnedWithIssue: loans.returned_with_issue,
      returned: loans.returned,
    },
    topEquipment: topEquipment.map((row) => ({ label: row.label, value: row.total })),
    assets: assetOrder
      .map((status) => ({ label: status, value: assets.find((row) => row.status === status)?.total ?? 0 })),
    daily: daily.map((row) => ({ day: row.day, first: row.bookings, second: row.loans })),
  };
}
