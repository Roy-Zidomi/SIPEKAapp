import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { cleanupAttachments, storageRemover } from "@/modules/attachments/cleanup";

// The daily housekeeping job runs this cleanup automatically; this route lets an
// Admin run it on demand. RLS limits the Admin to pending, rejected and expired rows.
export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const result = await withActorTransaction(actor, async (tx) => {
      const cleanup = await cleanupAttachments(tx, storageRemover(), { limit: 50 });
      await tx`
        insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${actor.id}, 'ATTACHMENT_CLEANUP', 'maintenance', 'attachments', ${tx.json(cleanup as never)}, ${requestId})
      `;
      return cleanup;
    });
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
