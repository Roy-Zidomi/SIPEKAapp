import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";

export async function listHelpdeskTickets(tx: TransactionSql, filters: { q?: string; status?: string } = {}) {
  return tx`
    select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority,
      ticket.urgent_flag, ticket.submitted_at, ticket.version, ticket.location_snapshot,
      category.name as category_name, domain.code as service_domain_code, domain.name as service_domain_name
    from app.tickets ticket
    join app.service_domains domain on domain.id = ticket.service_domain_id
    join app.ticket_categories category on category.id = ticket.category_id
    where domain.code <> 'FACILITY'
      and (${filters.status ?? ""} = '' or ticket.status = ${filters.status ?? ""})
      and (${filters.q ?? ""} = '' or ticket.ticket_number ilike ${`%${filters.q ?? ""}%`} or ticket.title ilike ${`%${filters.q ?? ""}%`})
    order by ticket.submitted_at desc, ticket.id desc
    limit 100
  `;
}
