import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { addServiceHoliday, holidayWindow, listServiceHolidays, serviceHolidaySchema } from "@/modules/tickets/target-settings";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN", "COORDINATOR"]);
    const items = await withActorTransaction(actor, (tx) => listServiceHolidays(tx, holidayWindow().earliest));
    return apiSuccess({ items }, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = serviceHolidaySchema.parse(await request.json());
    const key = idempotencyKey(request);
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "ADD_SERVICE_HOLIDAY", key, input, async () => ({
        status: 201,
        data: await addServiceHoliday(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
