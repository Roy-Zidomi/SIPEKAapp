import { requireActor } from "@/lib/auth/actor";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { pushConfiguration } from "@/modules/notifications/push-service";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    await requireActor();
    const config = pushConfiguration();
    return apiSuccess({ enabled: Boolean(config), public_key: config?.publicKey ?? null }, 200, requestId);
  });
}
