import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { supplyInformation } from "@/modules/tickets/commands";
import { informationReplySchema } from "@/modules/tickets/schemas";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const { ticketId } = await context.params;
    const input = informationReplySchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `INFORMATION:${ticketId}`, key, input, async () => ({
      status: 201, data: await supplyInformation(tx, actor, ticketId, input, requestId),
    })));
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
