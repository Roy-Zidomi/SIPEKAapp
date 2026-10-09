import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { notifyTicketStakeholders } from "@/modules/notifications/service";

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).nullable().optional().transform((value) => value || null),
});

export type TicketFeedback = { rating: number; comment: string | null; created_at: Date };

/** How many days after closing the reporter may still rate a ticket. */
export const feedbackWindowDays = 30;
const lowRating = 2;

export function withinFeedbackWindow(closedAt: Date | null, now = new Date()) {
  return !!closedAt && now.getTime() - closedAt.getTime() <= feedbackWindowDays * 86_400_000;
}

export async function ticketFeedback(tx: TransactionSql, ticketId: string): Promise<TicketFeedback | null> {
  const rows = await tx<TicketFeedback[]>`select rating, comment, created_at from app.ticket_feedback where ticket_id = ${ticketId}`;
  return rows[0] ?? null;
}

export async function submitTicketFeedback(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: z.infer<typeof feedbackSchema>,
  requestId: string,
) {
  const tickets = await tx<Array<{ id: string; ticket_number: string; status: string; origin_type: string; closed_at: Date | null }>>`
    select id, ticket_number, status, origin_type, closed_at from app.tickets
    where id = ${ticketId} and reporter_id = ${actor.id}
  `;
  const ticket = tickets[0];
  if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND", "Laporan tidak ditemukan.");
  if (ticket.status !== "CLOSED" || ticket.origin_type !== "USER") {
    throw new ApiError(409, "FEEDBACK_UNAVAILABLE", "Penilaian hanya dapat diberikan untuk laporan Anda yang sudah ditutup.");
  }
  if (!withinFeedbackWindow(ticket.closed_at)) {
    throw new ApiError(409, "FEEDBACK_WINDOW_CLOSED", `Penilaian dapat diberikan paling lambat ${feedbackWindowDays} hari setelah laporan ditutup.`);
  }
  // A concurrent second rating still fails on the primary key.
  if (await ticketFeedback(tx, ticketId)) throw new ApiError(409, "FEEDBACK_EXISTS", "Laporan ini sudah Anda nilai.");

  await tx`
    insert into app.ticket_feedback (ticket_id, reporter_id, rating, comment)
    values (${ticketId}, ${actor.id}, ${input.rating}, ${input.comment ?? null})
  `;
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticketId}, 'TICKET_FEEDBACK', 'ticket', ${ticketId}, ${tx.json({ rating: input.rating })}, ${requestId})
  `;
  // Coordinators hear about unhappy reporters so they can follow up while it still matters.
  if (input.rating <= lowRating) {
    await notifyTicketStakeholders(tx, {
      actorId: actor.id,
      ticketId,
      eventKey: `TICKET:FEEDBACK_LOW:${ticketId}`,
      title: `Pelapor kurang puas dengan ${ticket.ticket_number}`,
      body: input.comment ?? `Penilaian ${input.rating} dari 5.`,
      includeCoordinators: true,
    });
  }
  return ticketFeedback(tx, ticketId);
}
