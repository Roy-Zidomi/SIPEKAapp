import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { strongPasswordSchema } from "@/modules/auth/registration";

const schema = z.object({
  password: strongPasswordSchema,
  confirmation: z.string(),
}).refine((value) => value.password === value.confirmation, { path: ["confirmation"], message: "Konfirmasi kata sandi tidak cocok." });

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(undefined, { allowPasswordChange: true });
    const input = schema.parse(await request.json());
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: input.password });
    if (error) throw new ApiError(422, "PASSWORD_UPDATE_FAILED", "Kata sandi tidak dapat diperbarui.");
    await withActorTransaction(actor, async (tx) => {
      await tx`select app.complete_password_change()`;
      await tx`
        insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${actor.id}, 'PASSWORD_CHANGED', 'user', ${actor.id}, '{}'::jsonb, ${requestId})
      `;
    });
    return apiSuccess({ changed: true }, 200, requestId);
  }, { csrf: true });
}
