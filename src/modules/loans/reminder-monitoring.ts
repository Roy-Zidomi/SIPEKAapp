import "server-only";

import { z } from "zod";

import { database } from "@/lib/db/client";
import type { TransactionSql } from "@/lib/db/transaction";
import type { LoanReminderJobResult } from "@/modules/loans/reminders";
import type { EmailDispatchResult } from "@/modules/notifications/email-service";
import { emailSettings } from "@/modules/notifications/email-settings";
import type { PushDispatchResult } from "@/modules/notifications/push-service";

export const loanReminderJobAction = "LOAN_REMINDER_JOB";
export const loanReminderHealthyWithinHours = 26;

export type LoanReminderPushOutcome = PushDispatchResult & {
  deferred?: boolean;
};

export type LoanReminderEmailOutcome = EmailDispatchResult & {
  deferred?: boolean;
};

type JobRunBase = {
  requestId: string;
  startedAt: Date;
  completedAt: Date;
};

export type LoanReminderJobRunInput = JobRunBase & (
  | {
      status: "SUCCEEDED";
      reminders: LoanReminderJobResult;
      push: LoanReminderPushOutcome;
      email?: LoanReminderEmailOutcome;
    }
  | {
      status: "FAILED";
      errorCode: string;
      errorMessage: string;
    }
);

export type LoanReminderRun = {
  requestId: string;
  status: "SUCCEEDED" | "FAILED";
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  reminders: LoanReminderJobResult | null;
  push: LoanReminderPushOutcome | null;
  email: LoanReminderEmailOutcome | null;
  errorCode: string | null;
  errorMessage: string | null;
};

export type LoanReminderMonitoring = {
  health: "HEALTHY" | "DEGRADED" | "WAITING";
  stale: boolean;
  healthyWithinHours: number;
  recentRuns: LoanReminderRun[];
  deliveries: {
    pending: number;
    processing: number;
    failed: number;
    deliveredLast24Hours: number;
  };
  email: {
    /** OFF without SMTP_HOST; INVALID names the variables to fix, never their values. */
    state: "OFF" | "INVALID" | "READY";
    invalidVariables: string[];
    pending: number;
    processing: number;
    failed: number;
    sentLast24Hours: number;
  };
};

const nonNegativeInteger = z.number().int().nonnegative();
const timestamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)));
const reminderResultSchema = z.object({
  evaluated_at: timestamp,
  due_soon_window_hours: nonNegativeInteger,
  candidates: nonNegativeInteger,
  due_soon_loans: nonNegativeInteger,
  overdue_loans: nonNegativeInteger,
  notifications_created: nonNegativeInteger,
});
const pushOutcomeSchema = z.object({
  configured: z.boolean(),
  processed: nonNegativeInteger,
  delivered: nonNegativeInteger,
  failed: nonNegativeInteger,
  retry_scheduled: nonNegativeInteger,
  subscriptions_revoked: nonNegativeInteger,
  deferred: z.boolean().optional(),
});
const emailOutcomeSchema = z.object({
  configured: z.boolean(),
  processed: nonNegativeInteger,
  sent: nonNegativeInteger,
  failed: nonNegativeInteger,
  skipped: nonNegativeInteger,
  retry_scheduled: nonNegativeInteger,
  deferred: z.boolean().optional(),
});
const runPayloadSchema = z.object({
  status: z.enum(["SUCCEEDED", "FAILED"]),
  started_at: timestamp,
  completed_at: timestamp,
  duration_ms: nonNegativeInteger,
  reminders: reminderResultSchema.optional(),
  push: pushOutcomeSchema.optional(),
  // Runs recorded before email notifications have no email outcome.
  email: emailOutcomeSchema.optional(),
  error_code: z.string().min(1).max(120).optional(),
  error_message: z.string().min(1).max(500).optional(),
});

export async function insertLoanReminderJobRun(
  tx: TransactionSql,
  input: LoanReminderJobRunInput,
) {
  const common = {
    status: input.status,
    started_at: input.startedAt.toISOString(),
    completed_at: input.completedAt.toISOString(),
    duration_ms: Math.max(0, input.completedAt.getTime() - input.startedAt.getTime()),
  };
  const safeChanges = input.status === "SUCCEEDED"
    ? { ...common, reminders: input.reminders, push: input.push, ...(input.email ? { email: input.email } : {}) }
    : { ...common, error_code: input.errorCode, error_message: input.errorMessage };

  await tx`
    insert into app.activity_logs
      (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (
      null,
      ${loanReminderJobAction},
      'AUTOMATION',
      'loan-reminders',
      ${tx.json(safeChanges as never)},
      ${input.requestId}
    )
  `;
}

export async function recordLoanReminderJobRun(input: LoanReminderJobRunInput) {
  const sql = database();
  await sql.begin((tx) => insertLoanReminderJobRun(tx, input));
}

function parseRun(row: { request_id: string; safe_changes: unknown }): LoanReminderRun | null {
  const parsed = runPayloadSchema.safeParse(row.safe_changes);
  if (!parsed.success) return null;

  const payload = parsed.data;
  return {
    requestId: row.request_id,
    status: payload.status,
    startedAt: new Date(payload.started_at),
    completedAt: new Date(payload.completed_at),
    durationMs: payload.duration_ms,
    reminders: payload.reminders ?? null,
    push: payload.push ?? null,
    email: payload.email ?? null,
    errorCode: payload.error_code ?? null,
    errorMessage: payload.error_message ?? null,
  };
}

export async function loanReminderMonitoring(
  tx: TransactionSql,
  evaluatedAt = new Date(),
): Promise<LoanReminderMonitoring> {
  const deliveredSince = new Date(evaluatedAt.getTime() - 24 * 60 * 60 * 1000);
  const runRows = await tx<Array<{ request_id: string; safe_changes: unknown }>>`
    select request_id, safe_changes
    from app.activity_logs
    where action = ${loanReminderJobAction}
      and resource_type = 'AUTOMATION'
      and resource_id = 'loan-reminders'
    order by created_at desc, id desc
    limit 20
  `;
  const deliveryRows = await tx<Array<{
    pending: number;
    processing: number;
    failed: number;
    delivered_last_24_hours: number;
  }>>`
    select
      count(*) filter (where status = 'PENDING')::int as pending,
      count(*) filter (where status = 'PROCESSING')::int as processing,
      count(*) filter (where status = 'FAILED')::int as failed,
      count(*) filter (
        where status = 'DELIVERED' and delivered_at >= ${deliveredSince}
      )::int as delivered_last_24_hours
    from app.push_deliveries
  `;
  const emailRows = await tx<Array<{
    pending: number;
    processing: number;
    failed: number;
    sent_last_24_hours: number;
  }>>`
    select
      count(*) filter (where status = 'PENDING')::int as pending,
      count(*) filter (where status = 'PROCESSING')::int as processing,
      count(*) filter (where status = 'FAILED')::int as failed,
      count(*) filter (where status = 'SENT' and sent_at >= ${deliveredSince})::int as sent_last_24_hours
    from app.email_deliveries
  `;
  const recentRuns = runRows
    .map(parseRun)
    .filter((run): run is LoanReminderRun => run !== null);
  const lastRun = recentRuns[0] ?? null;
  const lastSuccessfulRun = recentRuns.find((run) => run.status === "SUCCEEDED") ?? null;
  const staleThreshold = loanReminderHealthyWithinHours * 60 * 60 * 1000;
  const stale = !lastSuccessfulRun
    || evaluatedAt.getTime() - lastSuccessfulRun.completedAt.getTime() > staleThreshold;
  const health = !lastRun
    ? "WAITING"
    : lastRun.status === "FAILED" || stale || lastRun.push?.deferred || lastRun.email?.deferred
      ? "DEGRADED"
      : "HEALTHY";
  const deliveries = deliveryRows[0];
  const emailDeliveries = emailRows[0];
  const settings = emailSettings();

  return {
    health,
    stale,
    healthyWithinHours: loanReminderHealthyWithinHours,
    recentRuns,
    deliveries: {
      pending: Number(deliveries?.pending ?? 0),
      processing: Number(deliveries?.processing ?? 0),
      failed: Number(deliveries?.failed ?? 0),
      deliveredLast24Hours: Number(deliveries?.delivered_last_24_hours ?? 0),
    },
    email: {
      state: settings.state,
      invalidVariables: settings.state === "INVALID" ? settings.variables : [],
      pending: Number(emailDeliveries?.pending ?? 0),
      processing: Number(emailDeliveries?.processing ?? 0),
      failed: Number(emailDeliveries?.failed ?? 0),
      sentLast24Hours: Number(emailDeliveries?.sent_last_24_hours ?? 0),
    },
  };
}
