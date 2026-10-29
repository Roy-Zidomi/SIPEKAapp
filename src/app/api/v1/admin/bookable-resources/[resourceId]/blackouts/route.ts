import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { createResourceBlackout } from "@/modules/bookings/commands";
import { createResourceBlackoutSchema } from "@/modules/bookings/schemas";

export async function POST(request: Request, context: { params: Promise<{ resourceId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const resourceId = z.uuid().parse((await context.params).resourceId);
    const input = createResourceBlackoutSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `CREATE_RESOURCE_BLACKOUT:${resourceId}`, key, input, async () => ({
        status: 201,
        data: await createResourceBlackout(tx, actor, resourceId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
