import { currentActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";

export async function GET(request: Request) {
  return handleApi(request, async (id) => {
    const actor = await currentActor();
    if (!actor) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Silakan masuk kembali.");
    return apiSuccess({ user: actor }, 200, id);
  });
}
