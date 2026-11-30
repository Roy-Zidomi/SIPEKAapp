import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export const masterEntitySchema = z.enum([
  "buildings", "rooms", "facility-categories", "facilities", "service-domains", "ticket-categories", "vendors", "technicians",
]);
export type MasterEntity = z.infer<typeof masterEntitySchema>;

const codeName = z.object({ code: z.string().trim().min(1).max(80), name: z.string().trim().min(2).max(160) });
const scopeIds = z.array(z.uuid()).min(1).max(20).refine((items) => new Set(items).size === items.length, {
  message: "Pilihan tidak boleh duplikat.",
});
const createSchemas = {
  buildings: codeName,
  rooms: codeName.extend({ building_id: z.uuid() }),
  "facility-categories": codeName,
  "service-domains": codeName.extend({ description: z.string().trim().max(3000).nullable().optional() }),
  facilities: codeName.omit({ code: true }).extend({ asset_code: z.string().trim().min(1).max(80), room_id: z.uuid(), facility_category_id: z.uuid() }),
  "ticket-categories": codeName.extend({
    service_domain_id: z.uuid(),
    requires_location: z.boolean().default(true),
    requires_building_scope: z.boolean().default(true),
  }),
  vendors: codeName.extend({ service_description: z.string().trim().max(3000).nullable().optional(), contact_name: z.string().trim().max(120).nullable().optional(), phone: z.string().trim().max(40).nullable().optional(), email: z.email().max(254).nullable().optional() }),
  technicians: z.discriminatedUnion("type", [
    z.object({ type: z.literal("INTERNAL"), name: z.string().trim().min(2).max(120), user_id: z.uuid(), specialty: z.string().trim().max(160).nullable().optional(), building_ids: scopeIds, ticket_category_ids: scopeIds }),
    z.object({ type: z.literal("EXTERNAL"), name: z.string().trim().min(2).max(120), vendor_id: z.uuid(), specialty: z.string().trim().max(160).nullable().optional() }),
  ]),
} as const;

const updateSchemas = {
  buildings: z.object({ name: z.string().trim().min(2).max(160).optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  rooms: z.object({ name: z.string().trim().min(2).max(160).optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  "facility-categories": z.object({ name: z.string().trim().min(2).max(160).optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  "service-domains": z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().trim().max(3000).nullable().optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  facilities: z.object({ name: z.string().trim().min(2).max(160).optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  "ticket-categories": z.object({
    name: z.string().trim().min(2).max(160).optional(),
    service_domain_id: z.uuid().optional(),
    requires_location: z.boolean().optional(),
    requires_building_scope: z.boolean().optional(),
    is_active: z.boolean().optional(),
    reason: z.string().trim().min(3).max(1000),
  }),
  vendors: z.object({ name: z.string().trim().min(2).max(160).optional(), service_description: z.string().trim().max(3000).nullable().optional(), contact_name: z.string().trim().max(120).nullable().optional(), phone: z.string().trim().max(40).nullable().optional(), email: z.email().max(254).nullable().optional(), is_active: z.boolean().optional(), reason: z.string().trim().min(3).max(1000) }),
  technicians: z.object({ name: z.string().trim().min(2).max(120).optional(), specialty: z.string().trim().max(160).nullable().optional(), is_active: z.boolean().optional(), building_ids: scopeIds.optional(), ticket_category_ids: scopeIds.optional(), reason: z.string().trim().min(3).max(1000) }),
} as const;

export function parseMasterCreate(entity: MasterEntity, value: unknown) { return createSchemas[entity].parse(value) as Record<string, unknown>; }
export function parseMasterUpdate(entity: MasterEntity, value: unknown) { return updateSchemas[entity].parse(value) as Record<string, unknown> & { reason: string }; }

export async function listMaster(tx: TransactionSql, entity: MasterEntity) {
  switch (entity) {
    case "buildings": return tx`select id, code, name, is_active, created_at, updated_at from app.buildings order by name`;
    case "rooms": return tx`select room.id, room.code, room.name, room.building_id, building.name as building_name, room.is_active, room.created_at, room.updated_at from app.rooms room join app.buildings building on building.id = room.building_id order by building.name, room.name`;
    case "facility-categories": return tx`select id, code, name, is_active, created_at, updated_at from app.facility_categories order by name`;
    case "service-domains": return tx`select id, code, name, description, is_active, created_at, updated_at from app.service_domains order by name`;
    case "facilities": return tx`select facility.id, facility.asset_code, facility.name, facility.room_id, room.name as room_name, facility.facility_category_id, category.name as category_name, facility.is_active, facility.created_at, facility.updated_at from app.facilities facility join app.rooms room on room.id = facility.room_id join app.facility_categories category on category.id = facility.facility_category_id order by facility.name`;
    case "ticket-categories": return tx`
      select category.id, category.code, category.name, category.service_domain_id,
        domain.name as service_domain_name, category.requires_location,
        category.requires_building_scope, category.is_active, category.created_at, category.updated_at
      from app.ticket_categories category
      join app.service_domains domain on domain.id = category.service_domain_id
      order by domain.name, category.name
    `;
    case "vendors": return tx`select id, code, name, service_description, contact_name, phone, email, is_active, created_at, updated_at from app.vendors order by name`;
    case "technicians": return tx`
      select technician.id, technician.name, technician.type, technician.user_id, technician.vendor_id,
        vendor.name as vendor_name, technician.specialty, technician.is_active,
        coalesce((
          select jsonb_agg(jsonb_build_object('id', building.id, 'name', building.name) order by building.name)
          from app.technician_buildings scope
          join app.buildings building on building.id = scope.building_id
          where scope.technician_id = technician.id
        ), '[]'::jsonb) as buildings,
        coalesce((
          select jsonb_agg(jsonb_build_object('id', category.id, 'name', category.name) order by category.name)
          from app.technician_ticket_categories scope
          join app.ticket_categories category on category.id = scope.ticket_category_id
          where scope.technician_id = technician.id
        ), '[]'::jsonb) as ticket_categories,
        technician.created_at, technician.updated_at
      from app.technicians technician
      left join app.vendors vendor on vendor.id = technician.vendor_id
      order by technician.name
    `;
  }
}

async function audit(tx: TransactionSql, actor: Actor, action: string, entity: string, id: string, changes: object, requestId: string) {
  await tx`insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id) values (${actor.id}, ${action}, ${entity}, ${id}, ${tx.json(changes as never)}, ${requestId})`;
}

export async function createMaster(tx: TransactionSql, actor: Actor, entity: MasterEntity, raw: unknown, requestId: string) {
  const data = parseMasterCreate(entity, raw);
  let rows;
  switch (entity) {
    case "buildings": rows = await tx`insert into app.buildings (code, name) values (${data.code as string}, ${data.name as string}) returning *`; break;
    case "rooms": rows = await tx`insert into app.rooms (building_id, code, name) values (${data.building_id as string}, ${data.code as string}, ${data.name as string}) returning *`; break;
    case "facility-categories": rows = await tx`insert into app.facility_categories (code, name) values (${data.code as string}, ${data.name as string}) returning *`; break;
    case "service-domains": rows = await tx`insert into app.service_domains (code, name, description) values (${data.code as string}, ${data.name as string}, ${data.description as string ?? null}) returning *`; break;
    case "facilities": rows = await tx`insert into app.facilities (room_id, facility_category_id, asset_code, name) values (${data.room_id as string}, ${data.facility_category_id as string}, ${data.asset_code as string}, ${data.name as string}) returning *`; break;
    case "ticket-categories": rows = await tx`
      insert into app.ticket_categories
        (code, name, service_domain_id, requires_location, requires_building_scope)
      values
        (${data.code as string}, ${data.name as string}, ${data.service_domain_id as string},
         ${data.requires_location as boolean}, ${data.requires_building_scope as boolean})
      returning *
    `; break;
    case "vendors": rows = await tx`insert into app.vendors (code, name, service_description, contact_name, phone, email) values (${data.code as string}, ${data.name as string}, ${data.service_description as string ?? null}, ${data.contact_name as string ?? null}, ${data.phone as string ?? null}, ${data.email as string ?? null}) returning *`; break;
    case "technicians": rows = await tx`insert into app.technicians (name, type, user_id, vendor_id, specialty) values (${data.name as string}, ${data.type as string}, ${data.type === "INTERNAL" ? data.user_id as string : null}, ${data.type === "EXTERNAL" ? data.vendor_id as string : null}, ${data.specialty as string ?? null}) returning *`; break;
  }
  if (!rows[0]) throw new ApiError(422, "MASTER_CREATE_FAILED", "Data induk tidak dapat dibuat.");
  if (entity === "technicians" && data.type === "INTERNAL") {
    const buildingIds = data.building_ids as string[];
    const categoryIds = data.ticket_category_ids as string[];
    const buildings = await tx`
      insert into app.technician_buildings (technician_id, building_id)
      select ${String(rows[0].id)}, building.id from app.buildings building
      where building.id in ${tx(buildingIds)} and building.is_active
      returning building_id
    `;
    const categories = await tx`
      insert into app.technician_ticket_categories (technician_id, ticket_category_id)
      select ${String(rows[0].id)}, category.id from app.ticket_categories category
      where category.id in ${tx(categoryIds)} and category.is_active
      returning ticket_category_id
    `;
    if (buildings.length !== buildingIds.length || categories.length !== categoryIds.length) {
      throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Gedung atau bidang teknisi tidak valid.");
    }
  }
  await audit(tx, actor, "MASTER_CREATED", entity, String(rows[0].id), { fields: Object.keys(data) }, requestId);
  return rows[0];
}

export async function updateMaster(tx: TransactionSql, actor: Actor, entity: MasterEntity, id: string, raw: unknown, requestId: string) {
  const data = parseMasterUpdate(entity, raw);
  let rows;
  switch (entity) {
    case "buildings": rows = await tx`update app.buildings set name = coalesce(${data.name as string ?? null}, name), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "rooms": rows = await tx`update app.rooms set name = coalesce(${data.name as string ?? null}, name), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "facility-categories": rows = await tx`update app.facility_categories set name = coalesce(${data.name as string ?? null}, name), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "service-domains": rows = await tx`update app.service_domains set name = coalesce(${data.name as string ?? null}, name), description = coalesce(${data.description as string ?? null}, description), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "facilities": rows = await tx`update app.facilities set name = coalesce(${data.name as string ?? null}, name), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "ticket-categories": rows = await tx`
      update app.ticket_categories
      set name = coalesce(${data.name as string ?? null}, name),
        service_domain_id = coalesce(${data.service_domain_id as string ?? null}, service_domain_id),
        requires_location = coalesce(${data.requires_location as boolean ?? null}, requires_location),
        requires_building_scope = coalesce(${data.requires_building_scope as boolean ?? null}, requires_building_scope),
        is_active = coalesce(${data.is_active as boolean ?? null}, is_active)
      where id = ${id}
      returning *
    `; break;
    case "vendors": rows = await tx`update app.vendors set name = coalesce(${data.name as string ?? null}, name), service_description = coalesce(${data.service_description as string ?? null}, service_description), contact_name = coalesce(${data.contact_name as string ?? null}, contact_name), phone = coalesce(${data.phone as string ?? null}, phone), email = coalesce(${data.email as string ?? null}, email), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
    case "technicians": rows = await tx`update app.technicians set name = coalesce(${data.name as string ?? null}, name), specialty = coalesce(${data.specialty as string ?? null}, specialty), is_active = coalesce(${data.is_active as boolean ?? null}, is_active) where id = ${id} returning *`; break;
  }
  if (!rows[0]) throw new ApiError(404, "MASTER_NOT_FOUND", "Data induk tidak ditemukan.");
  if (entity === "technicians" && (data.building_ids !== undefined || data.ticket_category_ids !== undefined)) {
    const technicians = await tx<Array<{ type: string }>>`
      select type from app.technicians where id = ${id}
    `;
    if (technicians[0]?.type !== "INTERNAL") {
      throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Cakupan gedung dan bidang hanya berlaku untuk teknisi internal.");
    }
    if (data.building_ids !== undefined) {
      const ids = data.building_ids as string[];
      await tx`delete from app.technician_buildings where technician_id = ${id}`;
      const inserted = await tx`
        insert into app.technician_buildings (technician_id, building_id)
        select ${id}, building.id from app.buildings building
        where building.id in ${tx(ids)} and building.is_active
        returning building_id
      `;
      if (inserted.length !== ids.length) throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Gedung teknisi tidak valid.");
    }
    if (data.ticket_category_ids !== undefined) {
      const ids = data.ticket_category_ids as string[];
      await tx`delete from app.technician_ticket_categories where technician_id = ${id}`;
      const inserted = await tx`
        insert into app.technician_ticket_categories (technician_id, ticket_category_id)
        select ${id}, category.id from app.ticket_categories category
        where category.id in ${tx(ids)} and category.is_active
        returning ticket_category_id
      `;
      if (inserted.length !== ids.length) throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Bidang teknisi tidak valid.");
    }
  }
  await audit(tx, actor, "MASTER_UPDATED", entity, id, { fields: Object.keys(data).filter((key) => key !== "reason"), reason: data.reason }, requestId);
  return rows[0];
}
