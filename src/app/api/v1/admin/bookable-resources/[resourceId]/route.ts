import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { catalogActivationSchema } from "@/modules/admin/schemas";
import { setBookableResourceActive } from "@/modules/bookings/commands";
import { resourceAdminDetail } from "@/modules/bookings/queries";

/** A room's whole policy for the Admin, with the revision a policy update must name. */
export async function GET(request: Request, context: { params: Promise<{ resourceId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const resourceId = z.uuid().parse((await context.params).resourceId);
    const detail = await withActorTransaction(actor, (tx) => resourceAdminDetail(tx, resourceId));
    return apiSuccess(detail, 200, requestId);
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ resourceId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const resourceId = z.uuid().parse((await context.params).resourceId);
    const input = catalogActivationSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => setBookableResourceActive(tx, actor, resourceId, input, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
