import { requireActor } from "@/lib/auth/actor";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { avatarUploadIntentSchema } from "@/modules/profile/schemas";
import { createAvatarUploadIntent } from "@/modules/profile/service";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    await enforceRateLimit(actor.id, "PROFILE_AVATAR_UPLOAD", 10, 60 * 60);
    const input = avatarUploadIntentSchema.parse(await request.json());
    return apiSuccess(await createAvatarUploadIntent(actor, input), 201, requestId);
  }, { csrf: true });
}
