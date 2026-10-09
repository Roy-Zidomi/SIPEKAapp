import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { addCalendarDays, calendarWeekday, campusWeekStart } from "@/lib/format/datetime";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { resourceWeekSchedule } from "@/modules/bookings/queries";

const weekParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));

export async function GET(request: Request, context: { params: Promise<{ resourceId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    await enforceRateLimit(actor.id, "RESOURCE_SCHEDULE", 120, 60);
    const resourceId = z.uuid().parse((await context.params).resourceId);
    const requested = weekParam.optional().parse(new URL(request.url).searchParams.get("week") || undefined);
    // Any day selects the Monday-to-Sunday campus week that contains it.
    const weekStart = requested ? addCalendarDays(requested, -((calendarWeekday(requested) + 6) % 7)) : campusWeekStart();
    const schedule = await withActorTransaction(actor, (tx) => resourceWeekSchedule(tx, resourceId, weekStart));
    return apiSuccess(schedule, 200, requestId);
  });
}
