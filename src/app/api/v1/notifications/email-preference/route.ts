import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { emailPreferenceSchema, readEmailPreference, setEmailPreference } from "@/modules/notifications/email-preferences";
import { emailDeliveryAvailable } from "@/modules/notifications/email-settings";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const preference = await withActorTransaction(actor, (tx) => readEmailPreference(tx, actor));
    return apiSuccess({ ...preference, configured: emailDeliveryAvailable() }, 200, requestId);
  });
}

export async function PUT(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    await enforceRateLimit(actor.id, "EMAIL_PREFERENCE", 10, 60);
    const input = emailPreferenceSchema.parse(await request.json());
    const configured = emailDeliveryAvailable();
    // Turning email off always works, so nobody is held to a channel the server cannot serve.
    if (input.enabled && !configured) {
      throw new ApiError(503, "EMAIL_NOT_CONFIGURED", "Server belum dikonfigurasi untuk mengirim email.");
    }
    const preference = await withActorTransaction(actor, (tx) => setEmailPreference(tx, actor, input.enabled, requestId));
    return apiSuccess({ ...preference, configured }, 200, requestId);
  }, { csrf: true });
}
