import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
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
