import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

/** A category reported this many times in one room within the window counts as a recurring problem. */
export const recurringThreshold = 3;
export const historyWindowDays = 90;

export type RecurringProblem = { room_id: string; room_name: string; building_name: string; category_name: string; total: number; last_submitted_at: Date };

export type RoomHistory = {
  room: { id: string; code: string; name: string; building_name: string; is_active: boolean };
  readiness: { status: string; checked_at: Date | null; valid_until: Date | null } | null;
  stats: { received: number; open: number; closed: number; median_resolution_hours: number | null };
  recurring: Array<{ category_name: string; total: number; last_submitted_at: Date }>;
  facilities: Array<{ id: string; name: string; asset_code: string; total: number; open: number }>;
};

/**
 * What has happened in one room: ticket counts over the window, recurring
 * categories and the facilities that break most. Coordinators read every
 * ticket, so the history is complete for them.
 */
export async function roomHistory(tx: TransactionSql, roomId: string, now = new Date()): Promise<RoomHistory> {
  const since = new Date(now.getTime() - historyWindowDays * 86_400_000);
  const rooms = await tx<Array<RoomHistory["room"]>>`
    select room.id, room.code, room.name, building.name as building_name, room.is_active
    from app.rooms room join app.buildings building on building.id = room.building_id
    where room.id = ${roomId}
  `;
  if (!rooms[0]) throw new ApiError(404, "ROOM_NOT_FOUND", "Ruangan tidak ditemukan.");
  const readiness = await tx<Array<NonNullable<RoomHistory["readiness"]>>>`
    select status, checked_at, valid_until from app.readiness_room_summaries(null) where room_id = ${roomId}
  `;
  const [stats] = await tx<Array<{ received: number; open: number; closed: number; median_resolution_hours: string | null }>>`
    select
      count(*) filter (where submitted_at >= ${since})::int as received,
      count(*) filter (where status not in ('CLOSED', 'REJECTED', 'CANCELLED'))::int as open,
      count(*) filter (where closed_at >= ${since})::int as closed,
      percentile_cont(0.5) within group (order by extract(epoch from closed_at - submitted_at) / 3600)
        filter (where closed_at >= ${since}) as median_resolution_hours
    from app.tickets where room_id = ${roomId}
  `;
  const recurring = await tx<RoomHistory["recurring"]>`
    select category.name as category_name, count(*)::int as total, max(ticket.submitted_at) as last_submitted_at
    from app.tickets ticket
    join app.ticket_categories category on category.id = ticket.category_id
    where ticket.room_id = ${roomId} and ticket.submitted_at >= ${since} and ticket.status <> 'REJECTED'
    group by category.name
    having count(*) >= ${recurringThreshold}
    order by total desc, category_name
  `;
  const facilities = await tx<RoomHistory["facilities"]>`
    select facility.id, facility.name, facility.asset_code,
      count(ticket.id) filter (where ticket.submitted_at >= ${since})::int as total,
      count(ticket.id) filter (where ticket.status not in ('CLOSED', 'REJECTED', 'CANCELLED'))::int as open
    from app.facilities facility
    left join app.tickets ticket on ticket.facility_id = facility.id
    where facility.room_id = ${roomId}
    group by facility.id
    order by total desc, facility.name
  `;
  return {
    room: rooms[0],
    readiness: readiness[0] ?? null,
    stats: {
      received: stats.received,
      open: stats.open,
      closed: stats.closed,
      median_resolution_hours: stats.median_resolution_hours === null ? null : Number(stats.median_resolution_hours),
    },
    recurring,
    facilities,
  };
}

/** Rooms where one category keeps coming back, worst first, for the coordinator dashboard. */
export async function recurringProblems(tx: TransactionSql, limit = 5, now = new Date()): Promise<RecurringProblem[]> {
  const since = new Date(now.getTime() - historyWindowDays * 86_400_000);
  return tx<RecurringProblem[]>`
    select room.id as room_id, room.name as room_name, building.name as building_name,
      category.name as category_name, count(*)::int as total, max(ticket.submitted_at) as last_submitted_at
    from app.tickets ticket
    join app.rooms room on room.id = ticket.room_id
    join app.buildings building on building.id = room.building_id
    join app.ticket_categories category on category.id = ticket.category_id
    where ticket.submitted_at >= ${since} and ticket.status <> 'REJECTED'
    group by room.id, room.name, building.name, category.name
    having count(*) >= ${recurringThreshold}
    order by total desc, last_submitted_at desc
    limit ${limit}
  `;
}
