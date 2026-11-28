import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";

export type ActiveAssignment = {
  id: string;
  ticket_id: string;
  handler_type: "INTERNAL" | "EXTERNAL";
  internal_technician_id: string | null;
  vendor_id: string | null;
  external_technician_id: string | null;
  technician_user_id: string | null;
  handler_snapshot: Record<string, unknown>;
};

export async function activeAssignment(tx: TransactionSql, ticketId: string): Promise<ActiveAssignment | null> {
  const rows = await tx<Array<ActiveAssignment>>`
    select a.id, a.ticket_id, a.handler_type, a.internal_technician_id, a.vendor_id,
      a.external_technician_id, tech.user_id as technician_user_id, a.handler_snapshot
    from app.ticket_assignments a
    left join app.technicians tech on tech.id = a.internal_technician_id
    where a.ticket_id = ${ticketId} and a.status = 'ACTIVE'
  `;
  return rows[0] ?? null;
}

/**
 * PRD BR-011: only the active handler starts, pauses, resumes, logs and resolves
 * work. The assigned technician records internal work; a coordinator records
 * vendor work, which has no account, and never internal work on a technician's
 * behalf. The database applies the same rule through app.can_record_work().
 */
export function canRecordWork(
  actor: Pick<Actor, "id" | "role">,
  assignment: Pick<ActiveAssignment, "handler_type" | "technician_user_id"> | null,
): boolean {
  if (!assignment) return false;
  if (assignment.handler_type === "INTERNAL") return actor.role === "TECHNICIAN" && assignment.technician_user_id === actor.id;
  return actor.role === "COORDINATOR";
}
