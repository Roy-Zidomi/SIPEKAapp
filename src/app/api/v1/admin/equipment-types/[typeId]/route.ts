import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { catalogActivationSchema } from "@/modules/admin/schemas";
import { setEquipmentTypeActive } from "@/modules/loans/commands";

export async function PATCH(request: Request, context: { params: Promise<{ typeId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const typeId = z.uuid().parse((await context.params).typeId);
    const input = catalogActivationSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => setEquipmentTypeActive(tx, actor, typeId, input, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
