import { serverEnv } from "@/lib/config/env";
import { ApiError } from "@/lib/http/api-error";
import { apiFailure, apiSuccess, requestId } from "@/lib/http/response";
import { matchesBearerSecret } from "@/lib/security/bearer-secret";
import { runLoanReminderJob } from "@/modules/loans/reminders";
import { dispatchPendingPushes } from "@/modules/notifications/push-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    const secret = serverEnv().CRON_SECRET;
    if (!secret) {
      throw new ApiError(503, "CRON_NOT_CONFIGURED", "Job pengingat belum dikonfigurasi server.");
    }
    if (!matchesBearerSecret(request.headers.get("authorization"), secret)) {
      throw new ApiError(401, "INVALID_CRON_AUTHORIZATION", "Kredensial job tidak valid.");
    }

    const reminders = await runLoanReminderJob();
    let push: Awaited<ReturnType<typeof dispatchPendingPushes>> | { configured: boolean; processed: number; delivered: number; deferred: true };
    try {
      push = await dispatchPendingPushes();
    } catch (error) {
      console.warn("Scheduled push dispatch deferred", { requestId: id, error });
      push = { configured: true, processed: 0, delivered: 0, deferred: true };
    }
    console.info("Loan reminder job completed", { requestId: id, ...reminders, push });
    return apiSuccess({ reminders, push }, 200, id);
  } catch (error) {
    console.error("Loan reminder job failed", { requestId: id, error });
    return apiFailure(error, id);
  }
}
