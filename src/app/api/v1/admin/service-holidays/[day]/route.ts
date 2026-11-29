import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { isCalendarDay } from "@/lib/format/datetime";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { removeServiceHoliday } from "@/modules/tickets/target-settings";

export async function DELETE(request: Request, context: { params: Promise<{ day: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const day = z.string().refine(isCalendarDay, "Tanggal tidak valid.").parse((await context.params).day);
    const result = await withActorTransaction(actor, (tx) => removeServiceHoliday(tx, actor, day, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
