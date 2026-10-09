import "server-only";

import { z } from "zod";

import type { TransactionSql } from "@/lib/db/transaction";
import { campusTimeZone } from "@/lib/format/datetime";
import { toPage, type PageRequest } from "@/lib/http/pagination";

export const openTicketStatuses = ["SUBMITTED", "NEED_INFORMATION", "TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING", "RESOLVED"] as const;
const ticketStatuses = [...openTicketStatuses, "CLOSED", "REJECTED", "CANCELLED"] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(ticketStatuses).optional().catch(undefined),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  building: z.uuid().optional().catch(undefined),
  room: z.uuid().optional().catch(undefined),
  from: day.optional().catch(undefined),
  to: day.optional().catch(undefined),
  target: z.enum(["OVERDUE", "DUE_SOON"]).optional().catch(undefined),
  sort: z.enum(["newest", "target"]).catch("newest"),
});

export type TicketFilters = z.infer<typeof filterSchema>;
export type TicketScope = "FACILITY" | "HELPDESK" | "ALL";

/** Reads list filters from search params, dropping any value that is not valid instead of failing the page. */
export function parseTicketFilters(params: Record<string, string | string[] | undefined>): TicketFilters {
  const single = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, (Array.isArray(value) ? value[0] : value) || undefined]));
  return filterSchema.parse({ ...single, q: single.q ?? "" });
}

/** Filter values as search params, for pagination links and "clear" links. */
export function filterParams(filters: TicketFilters): Record<string, string | undefined> {
  return { ...filters, sort: filters.sort === "newest" ? undefined : filters.sort, q: filters.q || undefined };
}

export function advancedFilterCount(filters: TicketFilters) {
  return [filters.priority, filters.category, filters.building, filters.from, filters.to, filters.target, filters.sort === "target" ? "sort" : undefined]
    .filter(Boolean).length;
}

export type TicketListRow = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  priority: string | null;
  urgent_flag: boolean;
  submitted_at: Date;
  closed_at: Date | null;
  target_at: Date | null;
  location_snapshot: { building?: { name?: string }; room?: { name?: string } } | null;
  category_name: string | null;
  service_domain_code: string;
  service_domain_name: string;
  /** People following the ticket; only coordinators can see other people's follows, so others get 0. */
  follower_count: number;
};

export async function listTickets(tx: TransactionSql, scope: TicketScope, filters: TicketFilters, page: PageRequest) {
  const rows = await tx<Array<TicketListRow & { total_count: number }>>`
    select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority, ticket.urgent_flag,
      ticket.submitted_at, ticket.closed_at, ticket.location_snapshot,
      category.name as category_name, domain.code as service_domain_code, domain.name as service_domain_name,
      app.ticket_target_at(ticket.submitted_at, ticket.priority) as target_at,
      (select count(*)::int from app.ticket_followers follower where follower.ticket_id = ticket.id) as follower_count,
      count(*) over()::int as total_count
    from app.tickets ticket
    join app.service_domains domain on domain.id = ticket.service_domain_id
    left join app.ticket_categories category on category.id = ticket.category_id
    left join app.rooms room on room.id = ticket.room_id
    where (${scope} = 'ALL' or (${scope} = 'FACILITY') = (domain.code = 'FACILITY'))
      and (${filters.status ?? null}::text is null or ticket.status = ${filters.status ?? null})
      and (${filters.priority ?? null}::text is null or ticket.priority = ${filters.priority ?? null})
      and (${filters.category ?? null}::uuid is null or ticket.category_id = ${filters.category ?? null})
      and (${filters.building ?? null}::uuid is null or room.building_id = ${filters.building ?? null})
      and (${filters.room ?? null}::uuid is null or ticket.room_id = ${filters.room ?? null})
      and (${filters.from ?? null}::date is null or (ticket.submitted_at at time zone ${campusTimeZone})::date >= ${filters.from ?? null}::date)
      and (${filters.to ?? null}::date is null or (ticket.submitted_at at time zone ${campusTimeZone})::date <= ${filters.to ?? null}::date)
      and (${filters.q} = '' or ticket.ticket_number ilike ${`%${filters.q}%`} or ticket.title ilike ${`%${filters.q}%`})
      and (
        ${filters.target ?? null}::text is null
        or (
          ticket.status in ${tx([...openTicketStatuses])}
          and app.ticket_target_at(ticket.submitted_at, ticket.priority) is not null
          and case ${filters.target ?? null}::text
            when 'OVERDUE' then app.ticket_target_at(ticket.submitted_at, ticket.priority) < clock_timestamp()
            else app.ticket_target_at(ticket.submitted_at, ticket.priority) >= clock_timestamp()
              and app.ticket_target_at(ticket.submitted_at, ticket.priority) - clock_timestamp()
                <= (app.ticket_target_at(ticket.submitted_at, ticket.priority) - ticket.submitted_at) * 0.25
          end
        )
      )
    order by
      case when ${filters.sort} = 'target' and ticket.status in ${tx([...openTicketStatuses])} then 0 else 1 end,
      case when ${filters.sort} = 'target' then app.ticket_target_at(ticket.submitted_at, ticket.priority) end nulls last,
      ticket.submitted_at desc, ticket.id desc
    limit ${page.page_size} offset ${page.offset}
  `;
  return toPage(rows, page);
}

/** Options for the category and building filters of one list. */
export async function ticketFilterOptions(tx: TransactionSql, scope: TicketScope) {
  const [categories, buildings] = await Promise.all([
    tx<Array<{ id: string; name: string }>>`
      select category.id, category.name from app.ticket_categories category
      join app.service_domains domain on domain.id = category.service_domain_id
      where category.is_active and (${scope} = 'ALL' or (${scope} = 'FACILITY') = (domain.code = 'FACILITY'))
      order by category.name
    `,
    tx<Array<{ id: string; name: string }>>`select id, name from app.buildings where is_active order by name`,
  ]);
  return { categories, buildings };
}
