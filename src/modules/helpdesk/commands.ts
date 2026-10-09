import "server-only";

import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { notifyTicketStakeholders } from "@/modules/notifications/service";
import type { createHelpdeskTicketSchema } from "@/modules/helpdesk/schemas";
import { assertRelatedTicket } from "@/modules/tickets/commands";

type CreateHelpdeskInput = z.infer<typeof createHelpdeskTicketSchema>;

export async function createHelpdeskTicket(
  tx: TransactionSql,
  actor: Actor,
  input: CreateHelpdeskInput,
  requestId: string,
) {
  const categories = await tx<Array<{
    id: string;
    name: string;
    requires_location: boolean;
    service_domain_id: string;
    domain_code: string;
    domain_name: string;
  }>>`
    select category.id, category.name, category.requires_location, category.service_domain_id,
      domain.code as domain_code, domain.name as domain_name
    from app.ticket_categories category
    join app.service_domains domain on domain.id = category.service_domain_id
    where category.id = ${input.category_id} and category.is_active and domain.is_active
      and domain.code <> 'FACILITY'
    limit 1
  `;
  const category = categories[0];
  if (!category) throw new ApiError(422, "INVALID_HELPDESK_CATEGORY", "Kategori helpdesk tidak tersedia.");
  if (category.requires_location && !input.room_id) {
    throw new ApiError(422, "HELPDESK_LOCATION_REQUIRED", "Kategori ini memerlukan lokasi ruangan.");
  }

  let locationSnapshot: Record<string, unknown> = {
    kind: "REMOTE",
    service_domain: { code: category.domain_code, name: category.domain_name },
  };
  if (input.room_id) {
    const locations = await tx<Array<{
      room_id: string; room_code: string; room_name: string; building_code: string; building_name: string;
    }>>`
      select room.id as room_id, room.code as room_code, room.name as room_name,
        building.code as building_code, building.name as building_name
      from app.rooms room
      join app.buildings building on building.id = room.building_id
      where room.id = ${input.room_id} and room.is_active and building.is_active
      limit 1
    `;
    const location = locations[0];
    if (!location) throw new ApiError(422, "INVALID_LOCATION", "Lokasi helpdesk tidak aktif.");
    locationSnapshot = {
      building: { code: location.building_code, name: location.building_name },
      room: { code: location.room_code, name: location.room_name },
      facility: null,
    };
  }

  await assertRelatedTicket(tx, input.related_ticket_id);
  const rows = await tx<Array<{
    id: string; ticket_number: string; title: string; status: string; version: number; submitted_at: Date;
  }>>`
    insert into app.tickets
      (reporter_id, room_id, category_id, service_domain_id, title, description,
       urgent_flag, location_snapshot, origin_type, related_ticket_id)
    values
      (${actor.id}, ${input.room_id ?? null}, ${category.id}, ${category.service_domain_id},
       ${input.title}, ${input.description}, ${input.urgent_flag}, ${tx.json(locationSnapshot as never)}, 'USER',
       ${input.related_ticket_id ?? null})
    returning id, ticket_number, title, status, version, submitted_at
  `;
  const ticket = rows[0];
  if (input.attachment_ids.length) {
    const linked = await tx<Array<{ id: string }>>`
      update app.attachments
      set status = 'LINKED', ticket_id = ${ticket.id}, linked_at = clock_timestamp()
      where id in ${tx(input.attachment_ids)} and uploaded_by = ${actor.id}
        and purpose = 'REPORT' and status = 'VALIDATED'
      returning id
    `;
    if (linked.length !== input.attachment_ids.length) {
      throw new ApiError(422, "INVALID_ATTACHMENT", "Satu atau lebih lampiran tidak dapat dikaitkan.");
    }
  }
  await tx`
    insert into app.ticket_status_histories (ticket_id, changed_by, from_status, to_status, request_id)
    values (${ticket.id}, ${actor.id}, null, 'SUBMITTED', ${requestId})
  `;
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticket.id}, 'HELPDESK_TICKET_CREATED', 'ticket', ${ticket.id},
      ${tx.json({ service_domain: category.domain_code, category_id: category.id, attachment_count: input.attachment_ids.length })},
      ${requestId})
  `;
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId: ticket.id,
    eventKey: `HELPDESK:SUBMITTED:${ticket.id}`,
    title: `Permintaan helpdesk baru ${ticket.ticket_number}`,
    body: `${category.name}: ${ticket.title}`,
    includeCoordinators: true,
  });
  return ticket;
}
