import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { profileNameSchema } from "@/modules/profile/schemas";
import { profileRecord, publicProfile, updateDisplayName } from "@/modules/profile/service";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const profile = await withActorTransaction(actor, (tx) => profileRecord(tx, actor));
    return apiSuccess(await publicProfile(profile), 200, requestId);
  });
}

export async function PATCH(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    await enforceRateLimit(actor.id, "PROFILE_UPDATE", 20, 60 * 60);
    const input = profileNameSchema.parse(await request.json());
    const profile = await withActorTransaction(actor, (tx) =>
      updateDisplayName(tx, actor, input.display_name, requestId));
    return apiSuccess(await publicProfile(profile), 200, requestId);
  }, { csrf: true });
}
