import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { avatarCompleteSchema } from "@/modules/profile/schemas";
import { completeAvatarUpload, deleteAvatarObject, publicProfile } from "@/modules/profile/service";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    await enforceRateLimit(actor.id, "PROFILE_AVATAR_COMPLETE", 12, 60 * 60);
    const input = avatarCompleteSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      completeAvatarUpload(tx, actor, input, requestId));
    if (result.previous_path && result.previous_path !== input.path) {
      await deleteAvatarObject(result.previous_path);
    }
    return apiSuccess(await publicProfile(result.profile), 200, requestId);
  }, { csrf: true });
}
