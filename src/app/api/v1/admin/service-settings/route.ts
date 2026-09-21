import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";

const schema = z.object({
  unit_name: z.string().trim().min(2).max(160),
  timezone: z.string().trim().min(3).max(64),
  emergency_contact: z.string().trim().max(1000).nullable(),
  storage_soft_limit_bytes: z.number().int().positive(),
  storage_hard_limit_bytes: z.number().int().positive(),
  ticket_upload_limit_bytes: z.number().int().positive(),
  reason: z.string().trim().min(3).max(1000),
}).refine((value) => value.storage_soft_limit_bytes < value.storage_hard_limit_bytes, {
  path: ["storage_soft_limit_bytes"], message: "Batas lunak harus lebih kecil dari batas keras.",
});

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const rows = await withActorTransaction(actor, (tx) => tx`select id, unit_name, timezone, emergency_contact, storage_soft_limit_bytes, storage_hard_limit_bytes, ticket_upload_limit_bytes, updated_at from app.service_settings where id = 1`);
    return apiSuccess(rows[0] ?? null, 200, requestId);
  });
}

export async function PATCH(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = schema.parse(await request.json());
    const setting = await withActorTransaction(actor, async (tx) => {
      const rows = await tx`
        update app.service_settings set unit_name = ${input.unit_name}, timezone = ${input.timezone},
          emergency_contact = ${input.emergency_contact}, storage_soft_limit_bytes = ${input.storage_soft_limit_bytes},
          storage_hard_limit_bytes = ${input.storage_hard_limit_bytes}, ticket_upload_limit_bytes = ${input.ticket_upload_limit_bytes},
          updated_by = ${actor.id}, updated_at = clock_timestamp() where id = 1 returning *
      `;
      await tx`
        insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${actor.id}, 'SERVICE_SETTINGS_UPDATED', 'service_settings', '1', ${tx.json({ reason: input.reason } as never)}, ${requestId})
      `;
      return rows[0];
    });
    return apiSuccess(setting, 200, requestId);
  }, { csrf: true });
}
