import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export async function ticketDetail(tx: TransactionSql, ticketId: string) {
  const tickets = await tx`
    select t.id, t.ticket_number, t.reporter_id, t.title, t.description, t.urgent_flag,
      t.priority, t.status, t.location_snapshot, t.submitted_at, t.first_triaged_at,
      t.first_started_at, t.closed_at, t.terminated_at, t.terminal_reason, t.version, t.origin_type,
      t.target_due_at as target_at, t.target_basis, t.duplicate_of_ticket_id,
      room.id as room_id, room.name as room_name, building.id as building_id,
      building.name as building_name, facility.name as facility_name,
      category.id as category_id, category.name as category_name,
      domain.id as service_domain_id, domain.code as service_domain_code, domain.name as service_domain_name
    from app.tickets t
    join app.service_domains domain on domain.id = t.service_domain_id
    left join app.rooms room on room.id = t.room_id
    left join app.buildings building on building.id = room.building_id
    left join app.facilities facility on facility.id = t.facility_id
    left join app.ticket_categories category on category.id = t.category_id
    where t.id = ${ticketId}
    limit 1
  `;
  if (!tickets[0]) throw new ApiError(404, "TICKET_NOT_FOUND", "Laporan tidak ditemukan.");

  const [assignments, workLogs, resolutions, comments, history, attachments] = await Promise.all([
    tx`
      select id, handler_type, vendor_id, handler_snapshot, assigned_at, ended_at, status, reason, end_reason
      from app.ticket_assignments where ticket_id = ${ticketId} order by assigned_at desc
    `,
    tx`
      select log.id, log.event_type, log.visibility, log.description, log.wait_reason_code,
        log.occurred_at, log.recorded_at, log.performer_snapshot,
        app.display_name(log.recorded_by) as recorded_by_name
      from app.work_logs log
      join app.ticket_assignments assignment on assignment.id = log.assignment_id
      where assignment.ticket_id = ${ticketId}
      order by log.recorded_at desc
    `,
    tx`
      select resolution.id, resolution.finding, resolution.action_summary, resolution.test_result,
        resolution.no_photo_reason, resolution.occurred_at, resolution.recorded_at, resolution.status,
        resolution.performer_snapshot, resolution.recorded_by,
        verification.id as verification_id, verification.decision, verification.notes as verification_notes,
        verification.verified_at, app.display_name(verification.verified_by) as verified_by_name
      from app.resolutions resolution
      left join app.verifications verification on verification.resolution_id = resolution.id
      where resolution.ticket_id = ${ticketId}
      order by resolution.recorded_at desc
    `,
    tx`
      select id, comment_type, visibility, body, created_at, app.display_name(author_id) as author_name
      from app.ticket_comments where ticket_id = ${ticketId} order by created_at
    `,
    tx`
      select id, from_status, to_status, reason, changed_at, app.display_name(changed_by) as changed_by_name
      from app.ticket_status_histories where ticket_id = ${ticketId} order by changed_at, id
    `,
    tx`
      select id, purpose, resolution_id, mime_type, size_bytes, visibility, created_at
      from app.attachments where ticket_id = ${ticketId} and status = 'LINKED' order by created_at
    `,
  ]);
  return { ticket: tickets[0], assignments, work_logs: workLogs, resolutions, comments, history, attachments };
}

export type RelatedTicket = { id: string; ticket_number: string; title: string; room_id: string | null; building_id: string | null; category_id: string | null };

/** The ticket a follow-up report refers to, if the actor can see it; anything else yields null. */
export async function relatedTicket(tx: TransactionSql, rawId: unknown): Promise<RelatedTicket | null> {
  if (typeof rawId !== "string" || !/^[0-9a-f-]{36}$/i.test(rawId)) return null;
  const rows = await tx<RelatedTicket[]>`
    select ticket.id, ticket.ticket_number, ticket.title, ticket.room_id, room.building_id, ticket.category_id
    from app.tickets ticket
    left join app.rooms room on room.id = ticket.room_id
    where ticket.id = ${rawId}
  `;
  return rows[0] ?? null;
}

/** What the reporter of a duplicate may see of the main report (PRD BR-024). */
export type DuplicateTarget = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  is_mine: boolean;
  is_following: boolean;
  can_follow: boolean;
};

export async function duplicateTarget(tx: TransactionSql, ticketId: string): Promise<DuplicateTarget | null> {
  const rows = await tx<Array<{ summary: DuplicateTarget | null }>>`select app.duplicate_target_summary(${ticketId}) as summary`;
  return rows[0]?.summary ?? null;
}

export type DuplicateCandidate = { id: string; ticket_number: string; title: string; status: string };

/** Open reports a coordinator is likely to pick as the main one: same service, same room, or same category when remote. */
export async function duplicateCandidates(tx: TransactionSql, ticketId: string): Promise<DuplicateCandidate[]> {
  return tx<DuplicateCandidate[]>`
    select target.id, target.ticket_number, target.title, target.status
    from app.tickets source
    join app.tickets target
      on target.id <> source.id
      and target.service_domain_id = source.service_domain_id
      and target.status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED')
      and (target.room_id = source.room_id or (source.room_id is null and target.category_id = source.category_id))
    where source.id = ${ticketId}
    order by target.submitted_at desc
    limit 10
  `;
}

export async function duplicateCount(tx: TransactionSql, ticketId: string): Promise<number> {
  const rows = await tx<Array<{ count: number }>>`select count(*)::int as count from app.tickets where duplicate_of_ticket_id = ${ticketId}`;
  return Number(rows[0]?.count ?? 0);
}
