import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { uploadIntentSchema } from "@/modules/attachments/schemas";
import { createUploadIntent } from "@/modules/attachments/service";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    await enforceRateLimit(actor.id, "ATTACHMENT_INTENT", 20, 60 * 60);
    const input = uploadIntentSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, "ATTACHMENT_INTENT", key, input, async () => ({
      status: 201, data: await createUploadIntent(tx, actor, input),
    }), 60 * 60 * 2));
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
