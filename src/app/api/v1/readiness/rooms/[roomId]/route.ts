import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { readinessRoomDetail } from "@/modules/readiness/queries";

export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const { roomId: rawRoomId } = await context.params;
    const roomId = z.uuid().parse(rawRoomId);
    const detail = await withActorTransaction(actor, (tx) => readinessRoomDetail(tx, actor, roomId));
    return apiSuccess(detail, 200, requestId);
  });
}
