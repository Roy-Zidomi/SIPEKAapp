import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";

export type TechnicianOption = {
  id: string;
  name: string;
  type: "INTERNAL" | "EXTERNAL";
  vendor_id: string | null;
  specialty: string | null;
  building_names: string;
  category_names: string;
};

/**
 * Active technicians a coordinator may pick for a ticket in this building and
 * category. Mirrors the assignment trigger (app.validate_assignment, migration 006):
 * the category must match, and the building only when the category is
 * handled per building.
 */
export function technicianOptions(tx: TransactionSql, filters: { buildingId?: string; ticketCategoryId?: string }) {
  return tx<TechnicianOption[]>`
    select technician.id, technician.name, technician.type, technician.vendor_id, technician.specialty,
      coalesce((
        select string_agg(building.name, ', ' order by building.name)
        from app.technician_buildings scope
        join app.buildings building on building.id = scope.building_id
        where scope.technician_id = technician.id
      ), '') as building_names,
      coalesce((
        select string_agg(category.name, ', ' order by category.name)
        from app.technician_ticket_categories scope
        join app.ticket_categories category on category.id = scope.ticket_category_id
        where scope.technician_id = technician.id
      ), '') as category_names
    from app.technicians technician
    where technician.is_active
      -- Same rule as the assignment trigger: the building only counts when the
      -- category is handled per building (LMS or campus accounts are not).
      and (
        ${filters.buildingId ?? null}::uuid is null
        or not coalesce((
          select category.requires_building_scope from app.ticket_categories category
          where category.id = ${filters.ticketCategoryId ?? null}
        ), true)
        or exists (
          select 1 from app.technician_buildings scope
          where scope.technician_id = technician.id and scope.building_id = ${filters.buildingId ?? null}
        )
      )
      and (${filters.ticketCategoryId ?? null}::uuid is null or exists (
        select 1 from app.technician_ticket_categories scope
        where scope.technician_id = technician.id and scope.ticket_category_id = ${filters.ticketCategoryId ?? null}
      ))
    order by technician.name
  `;
}
