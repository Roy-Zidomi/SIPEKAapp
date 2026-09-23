import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { deleteAvatarObject, publicProfile, removeAvatar } from "@/modules/profile/service";

export async function DELETE(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const result = await withActorTransaction(actor, (tx) => removeAvatar(tx, actor, requestId));
    await deleteAvatarObject(result.removed_path);
    return apiSuccess(await publicProfile(result.profile), 200, requestId);
  }, { csrf: true });
}
