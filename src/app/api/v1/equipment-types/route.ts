import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { listEquipmentTypes } from "@/modules/loans/queries";

/** Active equipment types with how many units can be lent now, as the loan form shows them. */
export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const items = await withActorTransaction(actor, (tx) => listEquipmentTypes(tx));
    return apiSuccess({ items }, 200, requestId);
  });
}
