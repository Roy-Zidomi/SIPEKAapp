import { serverEnv } from "@/lib/config/env";
import { ApiError, normalizeError } from "@/lib/http/api-error";
import { apiFailure, apiSuccess, requestId } from "@/lib/http/response";
import { matchesBearerSecret } from "@/lib/security/bearer-secret";
import { recordHousekeepingRun } from "@/modules/housekeeping/monitoring";
import { runHousekeepingJob } from "@/modules/housekeeping/service";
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
      throw new ApiError(503, "CRON_NOT_CONFIGURED", "Job housekeeping belum dikonfigurasi server.");
    }
    if (!matchesBearerSecret(request.headers.get("authorization"), secret)) {
      throw new ApiError(401, "INVALID_CRON_AUTHORIZATION", "Kredensial job tidak valid.");
    }

    startedAt = new Date();
    const result = await runHousekeepingJob(id);
    try {
      await dispatchPendingPushes();
    } catch (error) {
      console.warn("Housekeeping push dispatch deferred", { requestId: id, error });
    }
    try {
      await dispatchPendingEmails();
    } catch (error) {
      console.warn("Housekeeping email dispatch deferred", { requestId: id, error });
    }
    try {
      await recordHousekeepingRun({ requestId: id, status: "SUCCEEDED", startedAt, completedAt: new Date(), result });
    } catch (monitoringError) {
      console.error("Housekeeping job monitoring failed", { requestId: id, error: monitoringError });
    }
    console.info("Housekeeping job completed", { requestId: id, ...result });
    return apiSuccess(result, 200, id);
  } catch (error) {
    if (startedAt) {
      const normalized = normalizeError(error);
      try {
        await recordHousekeepingRun({
          requestId: id,
          status: "FAILED",
          startedAt,
          completedAt: new Date(),
          errorCode: normalized.code,
          errorMessage: normalized.message,
        });
      } catch (monitoringError) {
        console.error("Housekeeping job monitoring failed", { requestId: id, error: monitoringError });
      }
    }
    console.error("Housekeeping job failed", { requestId: id, error });
    return apiFailure(error, id);
  }
}
