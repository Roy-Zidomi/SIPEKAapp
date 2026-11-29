import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createTicket } from "@/modules/tickets/commands";
import { listTickets, parseTicketFilters } from "@/modules/tickets/list";
import { createTicketSchema } from "@/modules/tickets/schemas";

export async function POST(request: Request) {
  return handleApi(
    request,
    async (requestId) => {
      const actor = await requireActor(["REPORTER"]);
      const input = createTicketSchema.parse(await request.json());
      const key = idempotencyKey(request);
      const result = await withActorTransaction(actor, (tx) =>
        runIdempotent(tx, actor, "CREATE_TICKET", key, input, async () => ({
          status: 201,
          data: await createTicket(tx, actor, input, requestId),
        })),
      );
      return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
    },
    { csrf: true },
  );
}

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    await enforceRateLimit(actor.id, "TICKET_LIST", 120, 60);
    const url = new URL(request.url);
    // The same query and filters as the facility list page; RLS limits the rows to the caller's.
    const filters = parseTicketFilters(Object.fromEntries(url.searchParams));
    const page = parsePagination(url.searchParams);
    const result = await withActorTransaction(actor, (tx) => listTickets(tx, "FACILITY", filters, page));
    return apiSuccess(result, 200, requestId);
  });
}
