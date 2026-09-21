import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { masterEntitySchema, updateMaster } from "@/modules/admin/master-data";

export async function PATCH(request: Request, context: { params: Promise<{ entity: string; id: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const params = await context.params;
    const entity = masterEntitySchema.parse(params.entity);
    const body = await request.json();
    const item = await withActorTransaction(actor, (tx) => updateMaster(tx, actor, entity, params.id, body, requestId));
    return apiSuccess(item, 200, requestId);
  }, { csrf: true });
}
