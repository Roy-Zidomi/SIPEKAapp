import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { announcementUpdateSchema, updateAnnouncement } from "@/modules/announcements/service";

export async function PATCH(request: Request, context: { params: Promise<{ announcementId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR", "ADMIN"]);
    const id = z.uuid().parse((await context.params).announcementId);
    const input = announcementUpdateSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `UPDATE_ANNOUNCEMENT:${id}`, key, input, async () => ({
        status: 200,
        data: await updateAnnouncement(tx, actor, id, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
