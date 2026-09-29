import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { checkInBooking } from "@/modules/bookings/commands";
import { checkInBookingSchema } from "@/modules/bookings/schemas";

export async function POST(request: Request, context: { params: Promise<{ bookingId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const { bookingId: rawId } = await context.params;
    const bookingId = z.uuid().parse(rawId);
    const input = checkInBookingSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `CHECK_IN_BOOKING:${bookingId}`, key, input, async () => ({
        status: 200,
        data: await checkInBooking(tx, actor, bookingId, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.status, requestId);
  }, { csrf: true });
}
