import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const rows = await withActorTransaction(actor, (tx) => tx`
      update app.notifications
      set is_read = true, read_at = coalesce(read_at, clock_timestamp())
      where recipient_id = ${actor.id} and not is_read
      returning id
    `);
    return apiSuccess({ updated: rows.length }, 200, requestId);
  }, { csrf: true });
}
