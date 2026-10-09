import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { changeEquipmentAssetStatus } from "@/modules/loans/commands";
import { changeEquipmentAssetStatusSchema } from "@/modules/loans/schemas";

export async function POST(request: Request, context: { params: Promise<{ assetId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const { assetId: rawId } = await context.params;
    const assetId = z.uuid().parse(rawId);
    const input = changeEquipmentAssetStatusSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `CHANGE_ASSET_STATUS:${assetId}`, key, input, async () => ({
        status: 200,
        data: await changeEquipmentAssetStatus(tx, actor, assetId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
