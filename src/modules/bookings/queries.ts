import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { addCalendarDays, campusLocalToIso } from "@/lib/format/datetime";
import { ApiError } from "@/lib/http/api-error";
import { pageFromParam, toPage, type PageRequest } from "@/lib/http/pagination";

export async function listBookableResources(
  tx: TransactionSql,
  filters: { buildingId?: string; capacity?: number; startsAt?: string; endsAt?: string } = {},
) {
  return tx`
    select resource.id, resource.code, resource.name, resource.resource_type, resource.description,
      resource.capacity, resource.min_duration_minutes, resource.max_duration_minutes,
      resource.lead_time_minutes, room.id as room_id, room.name as room_name,
      building.id as building_id, building.name as building_name,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', feature.id, 'code', feature.code, 'name', feature.name) order by feature.name)
        from app.bookable_resource_features mapping
        join app.resource_features feature on feature.id = mapping.feature_id and feature.is_active
        where mapping.resource_id = resource.id
      ), '[]'::jsonb) as features,
      case
        when ${filters.startsAt ?? null}::timestamptz is null or ${filters.endsAt ?? null}::timestamptz is null then null
        else app.booking_slot_available(resource.id, ${filters.startsAt ?? null}::timestamptz, ${filters.endsAt ?? null}::timestamptz)
      end as available
    from app.bookable_resources resource
    join app.rooms room on room.id = resource.room_id
    join app.buildings building on building.id = room.building_id
    where resource.is_active and room.is_active and building.is_active
      and (${filters.buildingId ?? null}::uuid is null or building.id = ${filters.buildingId ?? null})
      and (${filters.capacity ?? null}::integer is null or resource.capacity >= ${filters.capacity ?? null})
    order by building.name, resource.name
  `;
}

export async function listBookings(tx: TransactionSql, filters: { status?: string; page?: PageRequest } = {}) {
  const status = filters.status;
  const page = filters.page ?? pageFromParam(undefined);
  const rows = await tx<Array<Record<string, unknown> & { total_count: number }>>`
    select booking.id, booking.purpose, booking.participant_count, booking.starts_at, booking.ends_at,
      booking.status, booking.version, booking.created_at, booking.decision_reason,
      resource.name as resource_name, resource.code as resource_code,
      room.name as room_name, building.name as building_name,
      app.display_name(booking.requester_id) as requester_name,
      count(*) over()::int as total_count
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    join app.rooms room on room.id = resource.room_id
    join app.buildings building on building.id = room.building_id
    where (${status ?? null}::text is null or booking.status = ${status ?? null})
    order by booking.starts_at desc, booking.id desc
    limit ${page.page_size} offset ${page.offset}
  `;
  return toPage(rows, page);
}

export async function bookingDetail(tx: TransactionSql, bookingId: string) {
  const bookings = await tx`
    select booking.*, resource.name as resource_name, resource.code as resource_code,
      resource.capacity, resource.cancellation_cutoff_minutes, resource.check_in_before_minutes,
      resource.check_in_after_minutes, room.name as room_name, building.name as building_name,
      app.display_name(booking.requester_id) as requester_name,
      app.display_name(booking.decided_by) as decided_by_name
    from app.bookings booking
    join app.bookable_resources resource on resource.id = booking.resource_id
    join app.rooms room on room.id = resource.room_id
    join app.buildings building on building.id = room.building_id
    where booking.id = ${bookingId}
    limit 1
  `;
  if (!bookings[0]) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
  const history = await tx`
    select history.id, history.from_status, history.to_status, history.reason,
      history.changed_at, app.display_name(history.changed_by) as changed_by_name
    from app.booking_histories history
    where history.booking_id = ${bookingId}
    order by history.changed_at, history.id
  `;
  return { booking: bookings[0], history };
}

export type ResourceAdminDetail = {
  resource: {
    id: string; code: string; name: string; resource_type: string; description: string | null; capacity: number;
    min_duration_minutes: number; max_duration_minutes: number; lead_time_minutes: number;
    cancellation_cutoff_minutes: number; check_in_before_minutes: number; check_in_after_minutes: number;
    is_active: boolean; revision: string; room_name: string; building_name: string;
  };
  features: Array<{ id: string; name: string; selected: boolean }>;
  hours: Array<{ day_of_week: number; opens_at: string; closes_at: string; is_active: boolean }>;
  blackouts: Array<{ id: string; starts_at: Date; ends_at: Date; reason: string; created_by_name: string | null }>;
  pastBlackouts: Array<{ id: string; starts_at: Date; ends_at: Date; reason: string; created_by_name: string | null }>;
  upcomingBookings: Array<{ id: string; starts_at: Date; ends_at: Date; status: string; purpose: string; participant_count: number; requester_name: string }>;
};

/** Everything the Admin needs to manage one bookable room. Admin only (RLS). */
export async function resourceAdminDetail(tx: TransactionSql, resourceId: string, now = new Date()): Promise<ResourceAdminDetail> {
  const resources = await tx<Array<ResourceAdminDetail["resource"]>>`
    select resource.id, resource.code, resource.name, resource.resource_type, resource.description, resource.capacity,
      resource.min_duration_minutes, resource.max_duration_minutes, resource.lead_time_minutes,
      resource.cancellation_cutoff_minutes, resource.check_in_before_minutes, resource.check_in_after_minutes,
      resource.is_active, resource.updated_at::text as revision,
      room.name as room_name, building.name as building_name
    from app.bookable_resources resource
    join app.rooms room on room.id = resource.room_id
    join app.buildings building on building.id = room.building_id
    where resource.id = ${resourceId}
  `;
  if (!resources[0]) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Resource tidak ditemukan.");
  const features = await tx<ResourceAdminDetail["features"]>`
    select feature.id, feature.name,
      exists (
        select 1 from app.bookable_resource_features mapping
        where mapping.resource_id = ${resourceId} and mapping.feature_id = feature.id
      ) as selected
    from app.resource_features feature
    where feature.is_active
    order by feature.name
  `;
  const hours = await tx<ResourceAdminDetail["hours"]>`
    select day_of_week, to_char(opens_at, 'HH24:MI') as opens_at, to_char(closes_at, 'HH24:MI') as closes_at, is_active
    from app.resource_availability_rules
    where resource_id = ${resourceId}
    order by day_of_week
  `;
  // Closures still to come or running, plus those that ended in the last 180 days as history.
  const blackouts = await tx<ResourceAdminDetail["blackouts"]>`
    select blackout.id, blackout.starts_at, blackout.ends_at, blackout.reason,
      app.display_name(blackout.created_by) as created_by_name
    from app.resource_blackouts blackout
    where blackout.resource_id = ${resourceId}
      and blackout.ends_at > ${now}::timestamptz - interval '180 days'
    order by blackout.starts_at, blackout.id
  `;
  const upcomingBookings = await tx<ResourceAdminDetail["upcomingBookings"]>`
    select booking.id, booking.starts_at, booking.ends_at, booking.status, booking.purpose, booking.participant_count,
      app.display_name(booking.requester_id) as requester_name
    from app.bookings booking
    where booking.resource_id = ${resourceId}
      and booking.status in ('PENDING_APPROVAL', 'APPROVED', 'CHECKED_IN')
      and booking.ends_at > ${now}
    order by booking.starts_at, booking.id
    limit 50
  `;
  const ended = (blackout: (typeof blackouts)[number]) => blackout.ends_at.getTime() <= now.getTime();
  return {
    resource: resources[0],
    features,
    hours,
    blackouts: blackouts.filter((blackout) => !ended(blackout)),
    pastBlackouts: blackouts.filter(ended).reverse().slice(0, 10),
    upcomingBookings,
  };
}

export type ScheduleSlot = { kind: "BOOKED" | "PENDING" | "BLACKOUT"; starts_at: Date; ends_at: Date; is_mine: boolean; note: string | null };

/** One campus week (Monday to Sunday) of a resource: opening hours and busy ranges without requester details. */
export async function resourceWeekSchedule(tx: TransactionSql, resourceId: string, weekStart: string) {
  const resources = await tx<Array<{ id: string; name: string; min_duration_minutes: number; max_duration_minutes: number; lead_time_minutes: number }>>`
    select id, name, min_duration_minutes, max_duration_minutes, lead_time_minutes
    from app.bookable_resources where id = ${resourceId}
  `;
  if (!resources[0]) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Resource tidak ditemukan.");
  const rules = await tx<Array<{ day_of_week: number; opens_at: string; closes_at: string }>>`
    select day_of_week, to_char(opens_at, 'HH24:MI') as opens_at, to_char(closes_at, 'HH24:MI') as closes_at
    from app.resource_availability_rules
    where resource_id = ${resourceId} and is_active
    order by day_of_week
  `;
  const slots = await tx<ScheduleSlot[]>`
    select kind, starts_at, ends_at, is_mine, note
    from app.resource_schedule(
      ${resourceId},
      ${campusLocalToIso(`${weekStart}T00:00`)}::timestamptz,
      ${campusLocalToIso(`${addCalendarDays(weekStart, 7)}T00:00`)}::timestamptz
    )
  `;
  return { resource: resources[0], week_start: weekStart, rules, slots };
}
