import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { idempotencyKey, runIdempotent } from "@/lib/security/idempotency";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createLoanRequest } from "@/modules/loans/commands";
import { loanStatuses, type LoanStatus } from "@/modules/loans/domain";
import { listLoans } from "@/modules/loans/queries";
import { loanDeadlineStates, type LoanDeadlineState } from "@/modules/loans/reminder-policy";
import { createLoanSchema } from "@/modules/loans/schemas";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["REPORTER", "ADMIN"]);
    const rawStatus = new URL(request.url).searchParams.get("status") ?? undefined;
    const rawDeadline = new URL(request.url).searchParams.get("deadline") ?? undefined;
    const status = rawStatus && loanStatuses.includes(rawStatus as LoanStatus) ? rawStatus as LoanStatus : undefined;
    const deadline = rawDeadline && loanDeadlineStates.includes(rawDeadline as LoanDeadlineState)
      ? rawDeadline as LoanDeadlineState
      : undefined;
    const page = parsePagination(new URL(request.url).searchParams);
    const result = await withActorTransaction(actor, (tx) => listLoans(tx, { status, deadline, page }));
    return apiSuccess(result, 200, requestId);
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
