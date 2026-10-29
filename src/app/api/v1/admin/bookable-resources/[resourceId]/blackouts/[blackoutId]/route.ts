import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { deleteResourceBlackout } from "@/modules/bookings/commands";

export async function DELETE(request: Request, context: { params: Promise<{ resourceId: string; blackoutId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const params = await context.params;
    const resourceId = z.uuid().parse(params.resourceId);
    const blackoutId = z.uuid().parse(params.blackoutId);
    const result = await withActorTransaction(actor, (tx) => deleteResourceBlackout(tx, actor, resourceId, blackoutId, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
