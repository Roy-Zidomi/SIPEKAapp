import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { endAnnouncement, endAnnouncementSchema } from "@/modules/announcements/service";

export async function POST(request: Request, context: { params: Promise<{ announcementId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR", "ADMIN"]);
    const id = z.uuid().parse((await context.params).announcementId);
    const input = endAnnouncementSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `END_ANNOUNCEMENT:${id}`, key, input, async () => ({
        status: 200,
        data: await endAnnouncement(tx, actor, id, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
