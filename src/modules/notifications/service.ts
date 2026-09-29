import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";

export type NotificationType =
  | "ASSIGNMENT"
  | "TICKET_UPDATE"
  | "READINESS_ALERT"
  | "BOOKING_SUBMITTED"
  | "BOOKING_DECISION"
  | "LOAN_SUBMITTED"
  | "LOAN_UPDATE";

export type NotificationResource = "TICKET" | "READINESS" | "BOOKING" | "LOAN";

type NotificationInput = {
  recipientId: string;
  type: NotificationType;
  resourceType: NotificationResource;
  resourceId: string;
  eventKey: string;
  title: string;
  body: string;
  actionUrl: string;
  ticketId?: string;
  assignmentId?: string;
};

export async function createNotification(tx: TransactionSql, input: NotificationInput) {
  const rows = await tx<Array<{ id: string }>>`
    insert into app.notifications
      (recipient_id, ticket_id, assignment_id, type, resource_type, resource_id,
       event_key, title, body, action_url)
    values
      (${input.recipientId}, ${input.ticketId ?? null}, ${input.assignmentId ?? null},
       ${input.type}, ${input.resourceType}, ${input.resourceId}, ${input.eventKey},
       ${input.title}, ${input.body}, ${input.actionUrl})
    on conflict (recipient_id, event_key) do nothing
    returning id
  `;
  return rows[0]?.id ?? null;
}
