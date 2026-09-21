import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { submitResolution } from "@/modules/tickets/commands";
import { resolutionSchema } from "@/modules/tickets/schemas";

export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR", "TECHNICIAN"]);
    const { ticketId } = await context.params;
    const input = resolutionSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `RESOLUTION:${ticketId}`, key, input, async () => ({
      status: 201, data: await submitResolution(tx, actor, ticketId, input, requestId),
    })));
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
