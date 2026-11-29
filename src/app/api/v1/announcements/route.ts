import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import {
  announcementInputSchema,
  currentAnnouncements,
  publishAnnouncement,
  recentAnnouncements,
} from "@/modules/announcements/service";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const result = await withActorTransaction(actor, async (tx) => ({
      current: await currentAnnouncements(tx),
      recent: await recentAnnouncements(tx),
    }));
    return apiSuccess(result, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["COORDINATOR", "ADMIN"]);
    const input = announcementInputSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "PUBLISH_ANNOUNCEMENT", key, input, async () => ({
        status: 201,
        data: await publishAnnouncement(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
