import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { verifyResolution } from "@/modules/tickets/commands";
import { verificationSchema } from "@/modules/tickets/schemas";

export async function POST(request: Request, context: { params: Promise<{ resolutionId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR"]);
    const { resolutionId } = await context.params;
    const input = verificationSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `VERIFY:${resolutionId}`, key, input, async () => ({
      status: 201, data: await verifyResolution(tx, actor, resolutionId, input, requestId),
    })));
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
