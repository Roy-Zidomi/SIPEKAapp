import "server-only";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export async function listReadinessRooms(
  tx: TransactionSql,
  filters: { buildingId?: string; q?: string } = {},
) {
  const q = (filters.q ?? "").trim();
  return tx`
    select *
    from app.readiness_room_summaries(${filters.buildingId ?? null}) summary
    where (${q} = '' or summary.room_code ilike ${`%${q}%`} or summary.room_name ilike ${`%${q}%`})
    order by summary.building_name, summary.room_name
  `;
}

export async function readinessRoomDetail(tx: TransactionSql, actor: Actor, roomId: string) {
  const summaries = await tx`
    select * from app.readiness_room_summaries(null) summary where summary.room_id = ${roomId}
  `;
  if (!summaries[0]) throw new ApiError(404, "ROOM_NOT_FOUND", "Ruangan tidak ditemukan.");

  const canCheckRows = actor.role === "COORDINATOR"
    ? [{ allowed: true }]
    : actor.role === "TECHNICIAN"
      ? await tx<Array<{ allowed: boolean }>>`
          select exists (
            select 1
            from app.technicians technician
            join app.technician_buildings scope on scope.technician_id = technician.id
            join app.rooms room on room.building_id = scope.building_id
            where technician.user_id = ${actor.id} and technician.is_active and room.id = ${roomId}
          ) as allowed
        `
      : [{ allowed: false }];
  const canCheck = Boolean(canCheckRows[0]?.allowed);

  let latestCheck: Record<string, unknown> | null = null;
  let results: Record<string, unknown>[] = [];
  if (actor.role === "COORDINATOR" || (actor.role === "TECHNICIAN" && canCheck)) {
    const checks = await tx`
      select check_row.id, check_row.status, check_row.summary_notes, check_row.checked_at,
        check_row.valid_until, app.display_name(check_row.checked_by) as checked_by_name,
        template.name as template_name
      from app.room_readiness_checks check_row
      join app.readiness_templates template on template.id = check_row.template_id
      where check_row.room_id = ${roomId}
      order by check_row.checked_at desc, check_row.id desc
      limit 1
    `;
    latestCheck = checks[0] ?? null;
    if (latestCheck) {
      results = await tx`
        select result_row.id, result_row.label_snapshot, result_row.result,
          result_row.is_required_snapshot, result_row.is_critical_snapshot,
          result_row.sort_order_snapshot, result_row.notes,
          ticket.id as ticket_id, ticket.ticket_number, ticket.status as ticket_status
        from app.room_readiness_results result_row
        left join app.readiness_issue_tickets issue on issue.readiness_result_id = result_row.id
        left join app.tickets ticket on ticket.id = issue.ticket_id
        where result_row.check_id = ${String(latestCheck.id)}
        order by result_row.sort_order_snapshot
      ` as Record<string, unknown>[];
    }
  }

  const templates = canCheck
    ? await tx`
        select template.id, template.code, template.name, template.version,
          template.valid_for_minutes,
          coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', item.id,
              'code', item.code,
              'label', item.label,
              'description', item.description,
              'is_required', item.is_required,
              'is_critical', item.is_critical,
              'sort_order', item.sort_order
            ) order by item.sort_order)
            from app.readiness_template_items item
            where item.template_id = template.id
          ), '[]'::jsonb) as items
        from app.room_readiness_templates mapping
        join app.readiness_templates template on template.id = mapping.template_id
        where mapping.room_id = ${roomId} and template.is_active
        order by template.name, template.version desc
      `
    : [];

  return { room: summaries[0], can_check: canCheck, latest_check: latestCheck, results, templates };
}
