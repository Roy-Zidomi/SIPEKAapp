import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { attachmentAccess } from "@/modules/attachments/service";

export async function GET(request: Request, context: { params: Promise<{ attachmentId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]);
    const { attachmentId } = await context.params;
    const data = await withActorTransaction(actor, (tx) => attachmentAccess(tx, attachmentId));
    return apiSuccess(data, 200, requestId);
  });
}
