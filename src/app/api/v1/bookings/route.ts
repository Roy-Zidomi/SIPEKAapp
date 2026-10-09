import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createBooking } from "@/modules/bookings/commands";
import { listBookings } from "@/modules/bookings/queries";
import { bookingStatuses } from "@/modules/bookings/domain";
import { createBookingSchema } from "@/modules/bookings/schemas";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const url = new URL(request.url);
    const rawStatus = url.searchParams.get("status") ?? undefined;
    const status = rawStatus && bookingStatuses.includes(rawStatus as never) ? rawStatus : undefined;
    const page = parsePagination(url.searchParams);
    const result = await withActorTransaction(actor, (tx) => listBookings(tx, { status, page }));
    return apiSuccess(result, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    await enforceRateLimit(actor.id, "CREATE_BOOKING", 20, 60);
    const input = createBookingSchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "CREATE_BOOKING", key, input, async () => ({
        status: 201,
        data: await createBooking(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
