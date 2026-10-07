import "server-only";

import { database } from "@/lib/db/client";
import type { TransactionSql } from "@/lib/db/transaction";
import {
  loanDueSoonWindowHours,
  planLoanReminders,
} from "@/modules/loans/reminder-policy";
import { createNotification } from "@/modules/notifications/service";

type LoanReminderCandidate = {
  id: string;
  requester_id: string;
  due_at: Date;
};

export type LoanReminderJobResult = {
  evaluated_at: string;
  due_soon_window_hours: number;
  candidates: number;
  due_soon_loans: number;
  overdue_loans: number;
  notifications_created: number;
};

export async function enqueueLoanReminderNotifications(
  tx: TransactionSql,
  evaluatedAt = new Date(),
): Promise<LoanReminderJobResult> {
  const windowEndsAt = new Date(evaluatedAt.getTime() + loanDueSoonWindowHours * 60 * 60 * 1000);
  const candidates = await tx<Array<LoanReminderCandidate>>`
    select loan.id, loan.requester_id, loan.due_at
    from app.loan_requests loan
    where loan.status = 'ON_LOAN'
      and loan.due_at <= ${windowEndsAt}
    order by loan.due_at, loan.id
    for update of loan skip locked
  `;
  const hasOverdueLoan = candidates.some((loan) => loan.due_at.getTime() <= evaluatedAt.getTime());
  const admins = hasOverdueLoan
    ? await tx<Array<{ id: string }>>`
        select user_id as id from app.active_user_ids_for_role('ADMIN')
      `
    : [];
  const plan = planLoanReminders(
    candidates.map((loan) => ({ id: loan.id, requesterId: loan.requester_id, dueAt: loan.due_at })),
    admins.map((admin) => admin.id),
    evaluatedAt,
  );
  let notificationsCreated = 0;

  for (const reminder of plan.reminders) {
    const created = await createNotification(tx, {
      recipientId: reminder.recipientId,
      type: "LOAN_UPDATE",
      resourceType: "LOAN",
      resourceId: reminder.loanId,
      eventKey: reminder.eventKey,
      title: reminder.title,
      body: reminder.body,
      actionUrl: reminder.actionUrl,
    });
    if (created) notificationsCreated += 1;
  }

  return {
    evaluated_at: evaluatedAt.toISOString(),
    due_soon_window_hours: loanDueSoonWindowHours,
    candidates: candidates.length,
    due_soon_loans: plan.dueSoonLoans,
    overdue_loans: plan.overdueLoans,
    notifications_created: notificationsCreated,
  };
}

export async function runLoanReminderJob(evaluatedAt = new Date()) {
  const sql = database();
  return sql.begin((tx) => enqueueLoanReminderNotifications(tx, evaluatedAt)) as Promise<LoanReminderJobResult>;
}
