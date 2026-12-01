import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { reportLoanReturn } from "@/modules/loans/commands";
import { reportLoanReturnSchema } from "@/modules/loans/schemas";

/** The requester reports they are done with the equipment, with photos; the Admin then receives it. */
export async function POST(request: Request, context: { params: Promise<{ loanId: string }> }) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    const { loanId: rawId } = await context.params;
    const loanId = z.uuid().parse(rawId);
    const input = reportLoanReturnSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => reportLoanReturn(tx, actor, loanId, input, requestId));
    return apiSuccess(result, 201, requestId);
  }, { csrf: true });
}
