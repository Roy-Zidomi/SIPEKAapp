import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { updateBookableResourcePolicy } from "@/modules/bookings/commands";
import { bookableResourcePolicySchema } from "@/modules/bookings/schemas";

export async function PUT(request: Request, context: { params: Promise<{ resourceId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const resourceId = z.uuid().parse((await context.params).resourceId);
    const input = bookableResourcePolicySchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `UPDATE_RESOURCE_POLICY:${resourceId}`, key, input, async () => ({
        status: 200,
        data: await updateBookableResourcePolicy(tx, actor, resourceId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
