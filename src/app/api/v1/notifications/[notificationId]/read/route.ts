import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";

export async function POST(request: Request, context: { params: Promise<{ notificationId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["TECHNICIAN"]);
    const { notificationId: rawId } = await context.params;
    const notificationId = z.uuid().parse(rawId);
    const rows = await withActorTransaction(actor, (tx) => tx<Array<{ id: string; is_read: boolean; read_at: Date }>>`
      update app.notifications
      set is_read = true, read_at = coalesce(read_at, clock_timestamp())
      where id = ${notificationId}
      returning id, is_read, read_at
    `);
    if (!rows[0]) throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notifikasi tidak ditemukan.");
    return apiSuccess(rows[0], 200, requestId);
  }, { csrf: true });
}
