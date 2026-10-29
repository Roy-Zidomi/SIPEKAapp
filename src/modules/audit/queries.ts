import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { addCalendarDays, campusLocalToIso } from "@/lib/format/datetime";
import { toPage, type PageRequest } from "@/lib/http/pagination";
import { actionsInCategory, isActivityCategory, type ActivityCategory } from "@/modules/audit/catalog";

export type ActivityFilters = { category?: ActivityCategory; from?: string; to?: string; q?: string };

export type ActivityEntry = {
  id: string;
  created_at: Date;
  action: string;
  resource_type: string;
  resource_id: string;
  safe_changes: Record<string, unknown>;
  request_id: string;
  actor_name: string | null;
  actor_role: string | null;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** A calendar day such as "2026-10-09"; impossible dates like "2026-02-31" are refused. */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Filters from the activity page's query string; anything invalid is dropped rather than rejected. */
export function parseActivityFilters(params: Params): ActivityFilters {
  const category = first(params.category);
  const from = first(params.from);
  const to = first(params.to);
  const q = first(params.q)?.trim().slice(0, 100);
  const validFrom = isCalendarDay(from) ? from : undefined;
  const validTo = isCalendarDay(to) && (!validFrom || to >= validFrom) ? to : undefined;
  return {
    category: isActivityCategory(category) ? category : undefined,
    from: validFrom,
    to: validTo,
    q: q || undefined,
  };
}

/** The bounds of the filters' campus days as instants: [start of `from`, start of the day after `to`). */
export function activityRange(filters: ActivityFilters) {
  return {
    from: filters.from ? campusLocalToIso(`${filters.from}T00:00`) : null,
    to: filters.to ? campusLocalToIso(`${addCalendarDays(filters.to, 1)}T00:00`) : null,
  };
}

/**
 * Activity log entries, newest first. Admin only: the activity log's RLS returns
 * nothing to other roles. Entries written by scheduled jobs have no actor and
 * show as "Sistem", which the search also matches.
 */
export async function listActivity(tx: TransactionSql, filters: ActivityFilters, page: PageRequest) {
  const actions = filters.category ? actionsInCategory(filters.category) : null;
  const range = activityRange(filters);
  const pattern = filters.q ? `%${filters.q}%` : null;
  const matchesSystem = Boolean(filters.q && "sistem".startsWith(filters.q.toLowerCase()));
  const rows = await tx<Array<ActivityEntry & { total_count: number }>>`
    select log.id, log.created_at, log.action, log.resource_type, log.resource_id, log.safe_changes, log.request_id,
      case when log.actor_id is null then null else app.display_name(log.actor_id) end as actor_name,
      role.code as actor_role,
      count(*) over()::int as total_count
    from app.activity_logs log
    left join app.users actor on actor.id = log.actor_id
    left join app.roles role on role.id = actor.role_id
    where (${actions}::text[] is null or log.action = any(${actions}::text[]))
      and (${range.from}::timestamptz is null or log.created_at >= ${range.from}::timestamptz)
      and (${range.to}::timestamptz is null or log.created_at < ${range.to}::timestamptz)
      and (
        ${pattern}::text is null
        or actor.display_name ilike ${pattern} or actor.email ilike ${pattern}
        or (${matchesSystem} and log.actor_id is null)
      )
    order by log.created_at desc, log.id desc
    limit ${page.page_size} offset ${page.offset}
  `;
  return toPage(rows, page);
}
