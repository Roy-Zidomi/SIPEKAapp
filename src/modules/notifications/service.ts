import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";

export type NotificationType =
  | "ASSIGNMENT"
  | "TICKET_UPDATE"
  | "READINESS_ALERT"
  | "BOOKING_SUBMITTED"
  | "BOOKING_DECISION"
  | "BOOKING_UPDATE"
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
  const rows = await tx<Array<{ created: boolean }>>`
    select app.create_notification_if_absent(
      ${input.recipientId}, ${input.ticketId ?? null}, ${input.assignmentId ?? null},
      ${input.type}, ${input.resourceType}, ${input.resourceId}, ${input.eventKey},
      ${input.title}, ${input.body}, ${input.actionUrl}
    ) as created
  `;
  return rows[0]?.created ?? false;
}

export async function notifyTicketStakeholders(
  tx: TransactionSql,
  input: {
    actorId: string;
    ticketId: string;
    eventKey: string;
    title: string;
    body: string;
    includeReporter?: boolean;
    includeCoordinators?: boolean;
    includeTechnician?: boolean;
  },
) {
  const recipients = await tx<Array<{ user_id: string }>>`
    select user_id
    from app.ticket_notification_recipient_ids(
      ${input.ticketId},
      ${input.includeReporter ?? false},
      ${input.includeCoordinators ?? false},
      ${input.includeTechnician ?? false}
    )
    where user_id <> ${input.actorId}
  `;
  for (const recipient of recipients) {
    await createNotification(tx, {
      recipientId: recipient.user_id,
      type: "TICKET_UPDATE",
      resourceType: "TICKET",
      resourceId: input.ticketId,
      ticketId: input.ticketId,
      eventKey: input.eventKey,
      title: input.title,
      body: input.body,
      actionUrl: `/app/tickets/${input.ticketId}`,
    });
  }
  return recipients.length;
}
