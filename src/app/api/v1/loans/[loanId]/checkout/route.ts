import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { checkoutLoan } from "@/modules/loans/commands";
import { checkoutLoanSchema } from "@/modules/loans/schemas";

export async function POST(request: Request, context: { params: Promise<{ loanId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const { loanId: rawId } = await context.params;
    const loanId = z.uuid().parse(rawId);
    const input = checkoutLoanSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => checkoutLoan(tx, actor, loanId, input, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
