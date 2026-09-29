import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { createReadinessTemplate } from "@/modules/readiness/commands";
import { createReadinessTemplateSchema } from "@/modules/readiness/schemas";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = createReadinessTemplateSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "CREATE_READINESS_TEMPLATE", key, input, async () => ({
        status: 201,
        data: await createReadinessTemplate(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
