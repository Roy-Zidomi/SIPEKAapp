import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";

export type RoomFacility = { id: string; name: string; asset_code: string | null };
export type RoomBookableResource = { id: string; name: string };

/** What anyone signed in may see about a room besides its readiness: its active facilities and bookable space. */
export async function roomOverview(tx: TransactionSql, roomId: string) {
  const facilities = await tx<RoomFacility[]>`
    select id, name, asset_code from app.facilities
    where room_id = ${roomId} and is_active
    order by name
  `;
  const resources = await tx<RoomBookableResource[]>`
    select id, name from app.bookable_resources
    where room_id = ${roomId} and is_active
    order by name
  `;
  return { facilities, resources };
}

/** The room's building, when the room and its building are active; used to start a report in that room. */
export async function activeRoomLocation(tx: TransactionSql, roomId: string | undefined) {
  if (!roomId || !/^[0-9a-f-]{36}$/i.test(roomId)) return null;
  const rows = await tx<Array<{ room_id: string; building_id: string }>>`
    select room.id as room_id, room.building_id
    from app.rooms room
    join app.buildings building on building.id = room.building_id
    where room.id = ${roomId} and room.is_active and building.is_active
  `;
  return rows[0] ?? null;
}
