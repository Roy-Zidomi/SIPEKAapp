import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { pageFromParam, toPage, type PageRequest } from "@/lib/http/pagination";

export async function listHelpdeskTickets(tx: TransactionSql, filters: { q?: string; status?: string; page?: PageRequest } = {}) {
  const page = filters.page ?? pageFromParam(undefined);
  const rows = await tx<Array<Record<string, unknown> & { total_count: number }>>`
    select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority,
      ticket.urgent_flag, ticket.submitted_at, ticket.version, ticket.location_snapshot,
      category.name as category_name, domain.code as service_domain_code, domain.name as service_domain_name,
      count(*) over()::int as total_count
    from app.tickets ticket
    join app.service_domains domain on domain.id = ticket.service_domain_id
    join app.ticket_categories category on category.id = ticket.category_id
    where domain.code <> 'FACILITY'
      and (${filters.status ?? ""} = '' or ticket.status = ${filters.status ?? ""})
      and (${filters.q ?? ""} = '' or ticket.ticket_number ilike ${`%${filters.q ?? ""}%`} or ticket.title ilike ${`%${filters.q ?? ""}%`})
    order by ticket.submitted_at desc, ticket.id desc
    limit ${page.page_size} offset ${page.offset}
  `;
  return toPage(rows, page);
}
