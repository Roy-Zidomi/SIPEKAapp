import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const result = await withActorTransaction(actor, async (tx) => {
      const candidates = await tx<Array<{ id: string; bucket: string; storage_key: string }>>`
        select id, bucket, storage_key from app.attachments
        where (status = 'PENDING' and upload_expires_at < clock_timestamp())
           or (status in ('REJECTED', 'EXPIRED') and created_at < clock_timestamp() - interval '1 hour')
        order by created_at limit 50 for update skip locked
      `;
      const supabase = createSupabaseAdminClient();
      let removed = 0;
      for (const item of candidates) {
        const { error } = await supabase.storage.from(item.bucket).remove([item.storage_key]);
        if (!error) {
          await tx`update app.attachments set status = 'EXPIRED', failure_reason = 'Dibersihkan oleh maintenance' where id = ${item.id}`;
          removed += 1;
        }
      }
      await tx`
        insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${actor.id}, 'ATTACHMENT_CLEANUP', 'maintenance', 'attachments', ${tx.json({ candidates: candidates.length, removed } as never)}, ${requestId})
      `;
      return { candidates: candidates.length, removed };
    });
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
