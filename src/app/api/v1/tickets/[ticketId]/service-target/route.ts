import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { reviseTargetSchema, reviseTicketTarget } from "@/modules/tickets/target-settings";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR"]);
    const ticketId = z.uuid().parse((await context.params).ticketId);
    const input = reviseTargetSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `REVISE_TICKET_TARGET:${ticketId}`, idempotencyKey(request), input, async () => ({
        status: 200,
        data: await reviseTicketTarget(tx, actor, ticketId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
