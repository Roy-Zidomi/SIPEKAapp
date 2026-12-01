import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { updateVerificationRule, verificationRule, verificationRuleSchema } from "@/modules/tickets/verification-rule";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN", "COORDINATOR"]);
    const rule = await withActorTransaction(actor, (tx) => verificationRule(tx));
    return apiSuccess(rule, 200, requestId);
  });
}

export async function PUT(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = verificationRuleSchema.parse(await request.json());
    const rule = await withActorTransaction(actor, (tx) => updateVerificationRule(tx, actor, input, requestId));
    return apiSuccess(rule, 200, requestId);
  }, { csrf: true });
}
