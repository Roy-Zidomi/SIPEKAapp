import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { createMaster, listMaster, masterEntitySchema } from "@/modules/admin/master-data";

export async function GET(request: Request, context: { params: Promise<{ entity: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const entity = masterEntitySchema.parse((await context.params).entity);
    const items = await withActorTransaction(actor, (tx) => listMaster(tx, entity));
    return apiSuccess({ items }, 200, requestId);
  });
}

export async function POST(request: Request, context: { params: Promise<{ entity: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const entity = masterEntitySchema.parse((await context.params).entity);
    const body = await request.json();
    const item = await withActorTransaction(actor, (tx) => createMaster(tx, actor, entity, body, requestId));
    return apiSuccess(item, 201, requestId);
  }, { csrf: true });
}
