import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { loanDetail } from "@/modules/loans/queries";

export async function GET(request: Request, context: { params: Promise<{ loanId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const { loanId: rawId } = await context.params;
    const loanId = z.uuid().parse(rawId);
    const result = await withActorTransaction(actor, (tx) => loanDetail(tx, loanId));
    return apiSuccess(result, 200, requestId);
  });
}
