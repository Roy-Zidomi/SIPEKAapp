import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { resetCredentialsSchema, userIdSchema } from "@/modules/admin/schemas";
import { resetCredentials } from "@/modules/admin/users";

export async function POST(request: Request, context: { params: Promise<{ userId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const userId = userIdSchema.parse((await context.params).userId);
    const input = resetCredentialsSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => resetCredentials(tx, actor, userId, input, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
