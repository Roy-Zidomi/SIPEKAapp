import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { completeUpload } from "@/modules/attachments/service";

export async function POST(request: Request, context: { params: Promise<{ attachmentId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    const { attachmentId } = await context.params;
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) => runIdempotent(tx, actor, `ATTACHMENT_COMPLETE:${attachmentId}`, key, {}, async () => ({
      status: 200, data: await completeUpload(tx, actor, attachmentId),
    })));
    if (!result.data.ok) throw new ApiError(result.data.code === "UNSUPPORTED_MEDIA" ? 415 : 422, result.data.code, result.data.message);
    return apiSuccess(result.data.attachment, result.status, requestId);
  }, { csrf: true });
}
