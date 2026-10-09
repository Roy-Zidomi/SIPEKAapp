import "server-only";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export type RoomOpenTicket = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  submitted_at: Date;
  affected: number;
  is_mine: boolean;
  is_following: boolean;
};

export type FollowedTicket = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  priority: string | null;
  building_name: string | null;
  room_name: string | null;
  service_domain_code: string;
  submitted_at: string;
  first_triaged_at: string | null;
  first_assigned_at: string | null;
  first_started_at: string | null;
  latest_resolution_at: string | null;
  closed_at: string | null;
  terminated_at: string | null;
  target_at: string | null;
  affected: number;
  followed_at: string;
};

export async function roomOpenTickets(tx: TransactionSql, roomId: string) {
  return tx<RoomOpenTicket[]>`select * from app.room_open_tickets(${roomId})`;
}

export async function followTicket(tx: TransactionSql, actor: Actor, ticketId: string, requestId: string) {
  const allowed = await tx<Array<{ allowed: boolean }>>`select app.can_follow_ticket(${ticketId}) as allowed`;
  if (!allowed[0]?.allowed) {
    throw new ApiError(409, "FOLLOW_UNAVAILABLE", "Laporan ini tidak dapat diikuti: sudah selesai atau merupakan laporan Anda sendiri.");
  }
  await tx`
    insert into app.ticket_followers (ticket_id, user_id) values (${ticketId}, ${actor.id})
    on conflict (ticket_id, user_id) do nothing
  `;
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticketId}, 'TICKET_FOLLOWED', 'ticket', ${ticketId}, '{}'::jsonb, ${requestId})
  `;
  return followedTicketSummary(tx, ticketId);
}

export async function unfollowTicket(tx: TransactionSql, actor: Actor, ticketId: string) {
  await tx`delete from app.ticket_followers where ticket_id = ${ticketId} and user_id = ${actor.id}`;
}

export async function followedTicketSummary(tx: TransactionSql, ticketId: string): Promise<FollowedTicket | null> {
  const rows = await tx<Array<{ summary: FollowedTicket | null }>>`select app.followed_ticket_summary(${ticketId}) as summary`;
  return rows[0]?.summary ?? null;
}

/** The actor's followed reports that are still open, newest follow first. */
export async function followedTickets(tx: TransactionSql, limit = 5): Promise<FollowedTicket[]> {
  const rows = await tx<Array<{ summary: FollowedTicket }>>`
    select app.followed_ticket_summary(follower.ticket_id) as summary
    from app.ticket_followers follower
    where follower.user_id = app.current_actor_id()
    order by follower.created_at desc
    limit ${limit}
  `;
  return rows.map((row) => row.summary).filter((summary) => summary && !["CLOSED", "REJECTED", "CANCELLED"].includes(summary.status));
}
