import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { technicianOptions } from "@/modules/tickets/technician-options";

const entitySchema = z.enum(["buildings", "rooms", "facilities", "facility-categories", "service-domains", "ticket-categories", "vendors", "technicians"]);

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const url = new URL(request.url);
    const entity = entitySchema.parse(url.searchParams.get("entity"));
    const parentId = z.uuid().nullable().parse(url.searchParams.get("parent_id"));
    const buildingId = z.uuid().optional().parse(url.searchParams.get("building_id") ?? undefined);
    const ticketCategoryId = z.uuid().optional().parse(url.searchParams.get("ticket_category_id") ?? undefined);
    const serviceDomainId = z.uuid().optional().parse(url.searchParams.get("service_domain_id") ?? undefined);

    const data = await withActorTransaction(actor, async (tx) => {
      switch (entity) {
        case "buildings": return tx`select id, code, name from app.buildings where is_active order by name`;
        case "rooms": return tx`select id, building_id, code, name from app.rooms where is_active and (${parentId}::uuid is null or building_id = ${parentId}) order by name`;
        case "facilities": return tx`select id, room_id, asset_code as code, name from app.facilities where is_active and (${parentId}::uuid is null or room_id = ${parentId}) order by name`;
        case "facility-categories": return tx`select id, code, name from app.facility_categories where is_active order by name`;
        case "service-domains": return tx`select id, code, name from app.service_domains where is_active order by name`;
        case "ticket-categories": return tx`
          select id, code, name, service_domain_id, requires_location, requires_building_scope
          from app.ticket_categories
          where is_active and (${serviceDomainId ?? null}::uuid is null or service_domain_id = ${serviceDomainId ?? null})
          order by name
        `;
        case "vendors": return tx`select id, code, name, service_description from app.vendors where is_active order by name`;
        case "technicians": return technicianOptions(tx, { buildingId, ticketCategoryId });
      }
    });
    return apiSuccess({ items: data }, 200, requestId);
  });
}
