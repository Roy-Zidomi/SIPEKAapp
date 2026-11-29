import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { markDuplicate } from "@/modules/tickets/commands";
import { duplicateSchema } from "@/modules/tickets/schemas";

/** PRD FR-022: a coordinator rejects a submitted report as a duplicate of an open one. */
export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR"]);
    const { ticketId } = await context.params;
    const input = duplicateSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `DUPLICATE:${ticketId}`, key, input, async () => ({
      status: 200, data: await markDuplicate(tx, actor, ticketId, input, requestId),
    })));
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
