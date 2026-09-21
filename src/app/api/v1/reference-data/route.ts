import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";

const entitySchema = z.enum(["buildings", "rooms", "facilities", "facility-categories", "ticket-categories", "vendors", "technicians"]);

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const url = new URL(request.url);
    const entity = entitySchema.parse(url.searchParams.get("entity"));
    const parentId = z.uuid().nullable().parse(url.searchParams.get("parent_id"));

    const data = await withActorTransaction(actor, async (tx) => {
      switch (entity) {
        case "buildings": return tx`select id, code, name from app.buildings where is_active order by name`;
        case "rooms": return tx`select id, building_id, code, name from app.rooms where is_active and (${parentId}::uuid is null or building_id = ${parentId}) order by name`;
        case "facilities": return tx`select id, room_id, asset_code as code, name from app.facilities where is_active and (${parentId}::uuid is null or room_id = ${parentId}) order by name`;
        case "facility-categories": return tx`select id, code, name from app.facility_categories where is_active order by name`;
        case "ticket-categories": return tx`select id, code, name from app.ticket_categories where is_active order by name`;
        case "vendors": return tx`select id, code, name, service_description from app.vendors where is_active order by name`;
        case "technicians": return tx`select id, name, type, vendor_id, specialty from app.technicians where is_active order by name`;
      }
    });
    return apiSuccess({ items: data }, 200, requestId);
  });
}
