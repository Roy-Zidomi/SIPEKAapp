import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createLoanRequest } from "@/modules/loans/commands";
import { loanStatuses } from "@/modules/loans/domain";
import { listLoans } from "@/modules/loans/queries";
import { createLoanSchema } from "@/modules/loans/schemas";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const rawStatus = new URL(request.url).searchParams.get("status") ?? undefined;
    const status = rawStatus && loanStatuses.includes(rawStatus as never) ? rawStatus : undefined;
    const items = await withActorTransaction(actor, (tx) => listLoans(tx, status));
    return apiSuccess({ items }, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER"]);
    await enforceRateLimit(actor.id, "CREATE_LOAN", 20, 60);
    const input = createLoanSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) =>
      runIdempotent(tx, actor, "CREATE_LOAN", idempotencyKey(request), input, async () => ({
        status: 201,
        data: await createLoanRequest(tx, actor, input, requestId),
      })),
    );
    return apiSuccess(result.data, result.replayed ? 200 : result.status, requestId);
  }, { csrf: true });
}
