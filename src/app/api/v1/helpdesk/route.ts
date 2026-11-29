import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createHelpdeskTicket } from "@/modules/helpdesk/commands";
import { createHelpdeskTicketSchema } from "@/modules/helpdesk/schemas";
import { listTickets, parseTicketFilters } from "@/modules/tickets/list";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    await enforceRateLimit(actor.id, "HELPDESK_LIST", 120, 60);
    const url = new URL(request.url);
    // The same query and filters as the helpdesk list page; RLS limits the rows to the caller's.
    const filters = parseTicketFilters(Object.fromEntries(url.searchParams));
    const page = parsePagination(url.searchParams);
    const result = await withActorTransaction(actor, (tx) => listTickets(tx, "HELPDESK", filters, page));
    return apiSuccess(result, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    await enforceRateLimit(actor.id, "CREATE_HELPDESK_TICKET", 20, 60);
    const input = createHelpdeskTicketSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "CREATE_HELPDESK_TICKET", idempotencyKey(request), input, async () => ({
        status: 201,
        data: await createHelpdeskTicket(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
