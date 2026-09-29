import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { createTicket } from "@/modules/tickets/commands";
import { createTicketSchema, ticketStatusSchema } from "@/modules/tickets/schemas";
import { enforceRateLimit } from "@/lib/security/rate-limit";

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
    const pagination = parsePagination(url.searchParams);
    const parsedStatus = ticketStatusSchema.nullable().safeParse(url.searchParams.get("status"));
    const status = parsedStatus.success ? parsedStatus.data : null;
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);

    const result = await withActorTransaction(actor, async (tx) => {
      const rows = await tx<
        Array<{
          id: string; ticket_number: string; title: string; status: string; priority: string | null;
          urgent_flag: boolean; submitted_at: Date; version: number; location_snapshot: unknown; total_count: number;
        }>
      >`
        select t.id, t.ticket_number, t.title, t.status, t.priority, t.urgent_flag,
          t.submitted_at, t.version, t.location_snapshot, count(*) over()::int as total_count
        from app.tickets t
        join app.service_domains domain on domain.id = t.service_domain_id
        where domain.code = 'FACILITY'
          and (${status}::text is null or t.status = ${status})
          and (${q} = '' or t.ticket_number ilike ${`%${q}%`} or t.title ilike ${`%${q}%`})
        order by t.submitted_at desc, t.id desc
        limit ${pagination.page_size} offset ${pagination.offset}
      `;
      return {
        items: rows.map((row) => ({
          id: row.id,
          ticket_number: row.ticket_number,
          title: row.title,
          status: row.status,
          priority: row.priority,
          urgent_flag: row.urgent_flag,
          submitted_at: row.submitted_at,
          version: row.version,
          location_snapshot: row.location_snapshot,
        })),
        page: pagination.page,
        page_size: pagination.page_size,
        total: rows[0]?.total_count ?? 0,
      };
    });
    return apiSuccess(result, 200, requestId);
  });
}
