import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { transitionBooking } from "@/modules/bookings/commands";
import { bookingTransitionSchema } from "@/modules/bookings/schemas";

export async function POST(request: Request, context: { params: Promise<{ bookingId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const { bookingId: rawId } = await context.params;
    const bookingId = z.uuid().parse(rawId);
    const input = bookingTransitionSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `BOOKING_TRANSITION:${bookingId}`, key, input, async () => ({
        status: 200,
        data: await transitionBooking(tx, actor, bookingId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
