import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { updateUserSchema, userIdSchema } from "@/modules/admin/schemas";
import { updateManagedUser } from "@/modules/admin/users";

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const userId = userIdSchema.parse((await context.params).userId);
    const input = updateUserSchema.parse(await request.json());
    const user = await withActorTransaction(actor, (tx) => updateManagedUser(tx, actor, userId, input, requestId));
    return apiSuccess(user, 200, requestId);
  }, { csrf: true });
}
