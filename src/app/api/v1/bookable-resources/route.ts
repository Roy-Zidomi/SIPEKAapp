import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { ApiError } from "@/lib/http/api-error";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { listBookableResources } from "@/modules/bookings/queries";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    await enforceRateLimit(actor.id, "RESOURCE_AVAILABILITY", 120, 60);
    const url = new URL(request.url);
    const buildingId = z.uuid().optional().parse(url.searchParams.get("building_id") || undefined);
    const capacity = z.coerce.number().int().min(1).max(1000).optional().parse(url.searchParams.get("capacity") || undefined);
    const startsAt = z.iso.datetime({ offset: true }).optional().parse(url.searchParams.get("starts_at") || undefined);
    const endsAt = z.iso.datetime({ offset: true }).optional().parse(url.searchParams.get("ends_at") || undefined);
    if ((startsAt && !endsAt) || (!startsAt && endsAt)) {
      throw new ApiError(422, "INCOMPLETE_TIME_RANGE", "Waktu mulai dan selesai harus diisi bersama.");
    }
    const items = await withActorTransaction(actor, (tx) => listBookableResources(tx, { buildingId, capacity, startsAt, endsAt }));
    return apiSuccess({ items }, 200, requestId);
  });
}
