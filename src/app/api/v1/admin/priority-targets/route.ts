import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { listPriorityTargets, priorityTargetsSchema, updatePriorityTargets } from "@/modules/tickets/target-settings";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN", "COORDINATOR"]);
    const items = await withActorTransaction(actor, (tx) => listPriorityTargets(tx));
    return apiSuccess({ items }, 200, requestId);
  });
}

export async function PUT(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = priorityTargetsSchema.parse(await request.json());
    const items = await withActorTransaction(actor, (tx) => updatePriorityTargets(tx, actor, input, requestId));
    return apiSuccess({ items }, 200, requestId);
  }, { csrf: true });
}
