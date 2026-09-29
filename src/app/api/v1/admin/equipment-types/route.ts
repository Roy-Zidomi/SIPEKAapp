import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { createEquipmentType } from "@/modules/loans/commands";
import { createEquipmentTypeSchema } from "@/modules/loans/schemas";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = createEquipmentTypeSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => createEquipmentType(tx, actor, input, requestId));
    return apiSuccess(result, 201, requestId);
  }, { csrf: true });
}
