import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { roomOpenTickets } from "@/modules/tickets/followers";

export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    await enforceRateLimit(actor.id, "ROOM_OPEN_TICKETS", 120, 60);
    const roomId = z.uuid().parse((await context.params).roomId);
    const items = await withActorTransaction(actor, (tx) => roomOpenTickets(tx, roomId));
    return apiSuccess({ items }, 200, requestId);
  });
}
