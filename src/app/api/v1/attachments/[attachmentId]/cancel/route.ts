import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";

export async function POST(request: Request, context: { params: Promise<{ attachmentId: string }> }) {
  return handleApi(request, async () => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
    const { attachmentId } = await context.params;
    await withActorTransaction(actor, async (tx) => {
      const { cancelUpload } = await import("@/modules/attachments/service");
      await cancelUpload(tx, actor, attachmentId);
    });
    return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
  }, { csrf: true });
}
