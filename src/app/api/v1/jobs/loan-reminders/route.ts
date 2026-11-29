import { serverEnv } from "@/lib/config/env";
import { ApiError, normalizeError } from "@/lib/http/api-error";
import { apiFailure, apiSuccess, requestId } from "@/lib/http/response";
import { matchesBearerSecret } from "@/lib/security/bearer-secret";
import {
  recordLoanReminderJobRun,
  type LoanReminderEmailOutcome,
  type LoanReminderPushOutcome,
} from "@/modules/loans/reminder-monitoring";
import { runLoanReminderJob } from "@/modules/loans/reminders";
import { dispatchPendingEmails } from "@/modules/notifications/email-service";
import { dispatchPendingPushes } from "@/modules/notifications/push-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const id = requestId(request);
  let startedAt: Date | null = null;
  try {
    const secret = serverEnv().CRON_SECRET;
    if (!secret) {
      throw new ApiError(503, "CRON_NOT_CONFIGURED", "Job pengingat belum dikonfigurasi server.");
    }
    if (!matchesBearerSecret(request.headers.get("authorization"), secret)) {
      throw new ApiError(401, "INVALID_CRON_AUTHORIZATION", "Kredensial job tidak valid.");
    }

    startedAt = new Date();
    const reminders = await runLoanReminderJob();
    let push: LoanReminderPushOutcome;
    try {
      push = await dispatchPendingPushes();
    } catch (error) {
      console.warn("Scheduled push dispatch deferred", { requestId: id, error });
      push = {
        configured: true,
        processed: 0,
        delivered: 0,
        failed: 0,
        retry_scheduled: 0,
        subscriptions_revoked: 0,
        deferred: true,
      };
    }
    let email: LoanReminderEmailOutcome;
    try {
      email = await dispatchPendingEmails();
    } catch (error) {
      console.warn("Scheduled email dispatch deferred", { requestId: id, error });
      email = {
        configured: true,
        processed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        retry_scheduled: 0,
        deferred: true,
      };
    }
    const completedAt = new Date();
    try {
      await recordLoanReminderJobRun({
        requestId: id,
        status: "SUCCEEDED",
        startedAt,
        completedAt,
        reminders,
        push,
        email,
      });
    } catch (monitoringError) {
      console.error("Loan reminder job monitoring failed", { requestId: id, error: monitoringError });
    }
    console.info("Loan reminder job completed", { requestId: id, ...reminders, push, email });
    return apiSuccess({ reminders, push, email }, 200, id);
  } catch (error) {
    if (startedAt) {
      const normalized = normalizeError(error);
      try {
        await recordLoanReminderJobRun({
          requestId: id,
          status: "FAILED",
          startedAt,
          completedAt: new Date(),
          errorCode: normalized.code,
          errorMessage: normalized.message,
        });
      } catch (monitoringError) {
        console.error("Loan reminder job monitoring failed", { requestId: id, error: monitoringError });
      }
    }
    console.error("Loan reminder job failed", { requestId: id, error });
    return apiFailure(error, id);
  }
}
