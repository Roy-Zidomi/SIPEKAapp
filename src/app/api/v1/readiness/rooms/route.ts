import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { listReadinessRooms } from "@/modules/readiness/queries";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    await enforceRateLimit(actor.id, "READINESS_LIST", 120, 60);
    const url = new URL(request.url);
    const buildingId = z.uuid().optional().parse(url.searchParams.get("building_id") || undefined);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const items = await withActorTransaction(actor, (tx) => listReadinessRooms(tx, { buildingId, q }));
    return apiSuccess({ items }, 200, requestId);
  });
}
