import "server-only";

import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createNotification } from "@/modules/notifications/service";
import { deriveReadinessStatus } from "@/modules/readiness/domain";
import type { createReadinessCheckSchema, createReadinessTemplateSchema } from "@/modules/readiness/schemas";

type CreateCheckInput = z.infer<typeof createReadinessCheckSchema>;
type CreateTemplateInput = z.infer<typeof createReadinessTemplateSchema>;

export async function createReadinessCheck(
  tx: TransactionSql,
  actor: Actor,
  input: CreateCheckInput,
  requestId: string,
) {
  const templates = await tx<Array<{ id: string; valid_for_minutes: number; room_code: string; room_name: string; building_code: string; building_name: string }>>`
    select template.id, template.valid_for_minutes, room.code as room_code, room.name as room_name,
      building.code as building_code, building.name as building_name
    from app.room_readiness_templates mapping
    join app.readiness_templates template on template.id = mapping.template_id and template.is_active
    join app.rooms room on room.id = mapping.room_id and room.is_active
    join app.buildings building on building.id = room.building_id and building.is_active
    where mapping.room_id = ${input.room_id} and mapping.template_id = ${input.template_id}
      and (
        ${actor.role} = 'COORDINATOR'
        or (
          ${actor.role} = 'TECHNICIAN'
          and exists (
            select 1
            from app.technicians technician
            join app.technician_buildings scope on scope.technician_id = technician.id
            where technician.user_id = ${actor.id}
              and technician.is_active
              and scope.building_id = room.building_id
          )
        )
      )
    limit 1
  `;
  const template = templates[0];
  if (!template) throw new ApiError(403, "READINESS_CHECK_FORBIDDEN", "Anda tidak berwenang memeriksa ruangan ini.");

  const items = await tx<Array<{
    id: string;
    code: string;
    label: string;
    ticket_category_id: string;
    is_required: boolean;
    is_critical: boolean;
    sort_order: number;
  }>>`
    select item.id, item.code, item.label, item.ticket_category_id,
      item.is_required, item.is_critical, item.sort_order
    from app.readiness_template_items item
    where item.template_id = ${input.template_id}
    order by item.sort_order
  `;
  const submitted = new Map(input.results.map((result) => [result.template_item_id, result]));
  if (items.length === 0 || submitted.size !== items.length || items.some((item) => !submitted.has(item.id))) {
    throw new ApiError(422, "INCOMPLETE_READINESS_CHECK", "Semua item checklist harus diisi.");
  }
  for (const item of items) {
    const value = submitted.get(item.id)!;
    if (item.is_required && value.result === "NOT_APPLICABLE") {
      throw new ApiError(422, "REQUIRED_ITEM_NOT_APPLICABLE", `Item ${item.label} wajib diperiksa.`);
    }
  }

  const status = deriveReadinessStatus(items.map((item) => ({
    result: submitted.get(item.id)!.result,
    isCritical: item.is_critical,
  })));
  const checks = await tx<Array<{ id: string; checked_at: Date; valid_until: Date }>>`
    insert into app.room_readiness_checks
      (room_id, template_id, checked_by, status, summary_notes, valid_until, request_id)
    values
      (${input.room_id}, ${input.template_id}, ${actor.id}, ${status}, ${input.summary_notes ?? null},
       clock_timestamp() + make_interval(mins => ${template.valid_for_minutes}), ${requestId})
    returning id, checked_at, valid_until
  `;
  const check = checks[0];
  const resultIds = new Map<string, string>();
  for (const item of items) {
    const value = submitted.get(item.id)!;
    const rows = await tx<Array<{ id: string }>>`
      insert into app.room_readiness_results
        (check_id, template_item_id, result, notes, item_code_snapshot, label_snapshot,
         is_required_snapshot, is_critical_snapshot, sort_order_snapshot)
      values
        (${check.id}, ${item.id}, ${value.result}, ${value.notes ?? null}, ${item.code}, ${item.label},
         ${item.is_required}, ${item.is_critical}, ${item.sort_order})
      returning id
    `;
    resultIds.set(item.id, rows[0].id);
  }

  const facilityDomains = await tx<Array<{ id: string }>>`
    select id from app.service_domains where code = 'FACILITY' and is_active limit 1
  `;
  if (!facilityDomains[0]) throw new ApiError(409, "FACILITY_DOMAIN_MISSING", "Domain fasilitas tidak tersedia.");
  const locationSnapshot = {
    building: { code: template.building_code, name: template.building_name },
    room: { code: template.room_code, name: template.room_name },
    facility: null,
  };
  const createdTickets: Array<{ id: string; ticket_number: string }> = [];
  for (const item of items) {
    const value = submitted.get(item.id)!;
    if (value.result !== "FAIL" || !item.is_critical) continue;
    const title = `Temuan kesiapan: ${item.label}`.slice(0, 160);
    const description = `Temuan otomatis dari pemeriksaan kesiapan ruang. ${value.notes ?? item.label}`;
    const tickets = await tx<Array<{ id: string; ticket_number: string }>>`
      insert into app.tickets
        (reporter_id, room_id, category_id, service_domain_id, origin_type, title, description,
         urgent_flag, priority, location_snapshot)
      values
        (${actor.id}, ${input.room_id}, ${item.ticket_category_id}, ${facilityDomains[0].id}, 'READINESS',
         ${title}, ${description}, true, 'CRITICAL', ${tx.json(locationSnapshot)})
      returning id, ticket_number
    `;
    const ticket = tickets[0];
    await tx`
      insert into app.ticket_status_histories
        (ticket_id, changed_by, from_status, to_status, reason, request_id)
      values
        (${ticket.id}, ${actor.id}, null, 'SUBMITTED', 'Dibuat dari temuan kesiapan kritis', ${requestId})
    `;
    await tx`
      insert into app.readiness_issue_tickets (readiness_result_id, ticket_id)
      values (${resultIds.get(item.id)!}, ${ticket.id})
    `;
    await tx`
      insert into app.activity_logs
        (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
      values
        (${actor.id}, ${ticket.id}, 'READINESS_TICKET_CREATED', 'readiness_check', ${check.id},
         ${tx.json({ readiness_result_id: resultIds.get(item.id), category_id: item.ticket_category_id })}, ${requestId})
    `;
    createdTickets.push(ticket);
  }

  await tx`
    insert into app.activity_logs
      (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values
      (${actor.id}, 'READINESS_CHECK_FINALIZED', 'readiness_check', ${check.id},
       ${tx.json({ room_id: input.room_id, template_id: input.template_id, status, ticket_count: createdTickets.length })}, ${requestId})
  `;

  if (status === "NOT_READY") {
    const coordinators = await tx<Array<{ id: string }>>`
      select user_row.id
      from app.users user_row
      join app.roles role on role.id = user_row.role_id
      where role.code = 'COORDINATOR' and user_row.is_active
    `;
    for (const coordinator of coordinators) {
      await createNotification(tx, {
        recipientId: coordinator.id,
        type: "READINESS_ALERT",
        resourceType: "READINESS",
        resourceId: check.id,
        eventKey: `READINESS:NOT_READY:${check.id}`,
        title: `Ruang ${template.room_name} belum siap`,
        body: `${createdTickets.length} temuan kritis masuk antrean laporan fasilitas.`,
        actionUrl: `/app/readiness/${input.room_id}`,
      });
    }
  }

  return { ...check, status, tickets: createdTickets };
}

export async function createReadinessTemplate(
  tx: TransactionSql,
  actor: Actor,
  input: CreateTemplateInput,
  requestId: string,
) {
  const rooms = await tx<Array<{ id: string }>>`
    select id from app.rooms where id in ${tx(input.room_ids)} and is_active
  `;
  if (rooms.length !== input.room_ids.length) throw new ApiError(422, "INVALID_ROOMS", "Satu atau lebih ruangan tidak aktif.");
  const categoryIds = [...new Set(input.items.map((item) => item.ticket_category_id))];
  const categories = await tx<Array<{ id: string }>>`
    select category.id
    from app.ticket_categories category
    join app.service_domains domain on domain.id = category.service_domain_id
    where category.id in ${tx(categoryIds)} and category.is_active and domain.code = 'FACILITY'
  `;
  if (categories.length !== categoryIds.length) {
    throw new ApiError(422, "INVALID_READINESS_CATEGORY", "Checklist hanya dapat membuat laporan kategori fasilitas.");
  }
  const templates = await tx<Array<{ id: string }>>`
    insert into app.readiness_templates
      (code, name, version, valid_for_minutes, created_by)
    values
      (${input.code.toUpperCase()}, ${input.name}, ${input.version}, ${input.valid_for_minutes}, ${actor.id})
    returning id
  `;
  const templateId = templates[0].id;
  for (const item of input.items) {
    await tx`
      insert into app.readiness_template_items
        (template_id, ticket_category_id, code, label, description, is_required, is_critical, sort_order)
      values
        (${templateId}, ${item.ticket_category_id}, ${item.code.toUpperCase()}, ${item.label},
         ${item.description ?? null}, ${item.is_required}, ${item.is_critical}, ${item.sort_order})
    `;
  }
  for (const roomId of input.room_ids) {
    await tx`
      insert into app.room_readiness_templates (room_id, template_id)
      values (${roomId}, ${templateId})
    `;
  }
  await tx`
    insert into app.activity_logs
      (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values
      (${actor.id}, 'READINESS_TEMPLATE_CREATED', 'readiness_template', ${templateId},
       ${tx.json({ room_count: input.room_ids.length, item_count: input.items.length, version: input.version })}, ${requestId})
  `;
  return { id: templateId };
}
