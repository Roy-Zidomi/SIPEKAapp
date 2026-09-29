import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { cancelLoan } from "@/modules/loans/commands";
import { cancelLoanSchema } from "@/modules/loans/schemas";

export async function POST(request: Request, context: { params: Promise<{ loanId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const { loanId: rawId } = await context.params;
    const loanId = z.uuid().parse(rawId);
    const input = cancelLoanSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => cancelLoan(tx, actor, loanId, input, requestId));
    return apiSuccess(result, 200, requestId);
  }, { csrf: true });
}
