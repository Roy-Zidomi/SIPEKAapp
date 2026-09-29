import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { bookingDetail } from "@/modules/bookings/queries";

export async function GET(request: Request, context: { params: Promise<{ bookingId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const { bookingId: rawId } = await context.params;
    const bookingId = z.uuid().parse(rawId);
    const detail = await withActorTransaction(actor, (tx) => bookingDetail(tx, bookingId));
    return apiSuccess(detail, 200, requestId);
  });
}
