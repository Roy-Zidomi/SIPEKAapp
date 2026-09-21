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
    const events = [
      ...detail.history.map((event) => ({ ...event, type: "STATUS", at: event.changed_at })),
      ...detail.comments.map((event) => ({ ...event, type: "COMMENT", at: event.created_at })),
      ...detail.work_logs.map((event) => ({ ...event, type: "WORK_LOG", at: event.recorded_at })),
    ].sort((left, right) => new Date(String(left.at)).getTime() - new Date(String(right.at)).getTime());
    return apiSuccess({ items: events }, 200, requestId);
  });
}
