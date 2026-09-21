import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { transitionTicket } from "@/modules/tickets/commands";
import { transitionSchema } from "@/modules/tickets/schemas";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    const { ticketId } = await context.params;
    const input = transitionSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `TRANSITION:${ticketId}:${input.action}`, key, input, async () => ({
      status: 200, data: await transitionTicket(tx, actor, ticketId, input, requestId),
    })));
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
