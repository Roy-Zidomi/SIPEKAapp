import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { createEquipmentAsset } from "@/modules/loans/commands";
import { listEquipmentAssets } from "@/modules/loans/queries";
import { createEquipmentAssetSchema } from "@/modules/loans/schemas";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const items = await withActorTransaction(actor, (tx) => listEquipmentAssets(tx));
    return apiSuccess({ items }, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = createEquipmentAssetSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => createEquipmentAsset(tx, actor, input, requestId));
    return apiSuccess(result, 201, requestId);
  }, { csrf: true });
}
