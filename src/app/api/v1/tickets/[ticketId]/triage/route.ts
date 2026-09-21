import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { triageTicket } from "@/modules/tickets/commands";
import { triageSchema } from "@/modules/tickets/schemas";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR"]);
    const { ticketId } = await context.params;
    const input = triageSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `TRIAGE:${ticketId}`, key, input, async () => ({
      status: 200, data: await triageTicket(tx, actor, ticketId, input, requestId),
    })));
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
