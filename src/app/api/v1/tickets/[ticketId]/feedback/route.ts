import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { feedbackSchema, submitTicketFeedback } from "@/modules/tickets/feedback";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const ticketId = z.uuid().parse((await context.params).ticketId);
    const input = feedbackSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `TICKET_FEEDBACK:${ticketId}`, idempotencyKey(request), input, async () => ({
        status: 201,
        data: await submitTicketFeedback(tx, actor, ticketId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
