import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { ticketDetail } from "@/modules/tickets/queries";

export async function GET(request: Request, context: { params: Promise<{ ticketId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    const { ticketId } = await context.params;
    const detail = await withActorTransaction(actor, (tx) => ticketDetail(tx, ticketId));
    return apiSuccess(detail, 200, requestId);
  });
}
