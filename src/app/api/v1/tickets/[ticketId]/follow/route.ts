import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { followTicket, unfollowTicket } from "@/modules/tickets/followers";

// Following is idempotent by nature (one row per person and ticket), so no Idempotency-Key is needed.
export async function POST(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const ticketId = z.uuid().parse((await context.params).ticketId);
    const summary = await withActorTransaction(actor, (tx) => followTicket(tx, actor, ticketId, requestId));
    return apiSuccess(summary, 200, requestId);
  }, { csrf: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const ticketId = z.uuid().parse((await context.params).ticketId);
    await withActorTransaction(actor, (tx) => unfollowTicket(tx, actor, ticketId));
    return apiSuccess({ following: false }, 200, requestId);
  }, { csrf: true });
}
