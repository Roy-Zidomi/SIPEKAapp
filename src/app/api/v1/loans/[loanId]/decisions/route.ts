import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { decideLoan } from "@/modules/loans/commands";
import { loanDecisionSchema } from "@/modules/loans/schemas";

export async function POST(request: Request, context: { params: Promise<{ loanId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const { loanId: rawId } = await context.params;
    const loanId = z.uuid().parse(rawId);
    const input = loanDecisionSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, `DECIDE_LOAN:${loanId}`, idempotencyKey(request), input, async () => ({
        status: 200,
        data: await decideLoan(tx, actor, loanId, input, requestId),
      })),
    );
    return apiSuccess(result.data, 200, requestId);
  }, { csrf: true });
}
