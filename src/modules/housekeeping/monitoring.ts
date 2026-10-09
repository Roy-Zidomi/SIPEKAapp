import "server-only";

import { database } from "@/lib/db/client";
import type { TransactionSql } from "@/lib/db/transaction";
import type { HousekeepingResult } from "@/modules/housekeeping/service";

export const housekeepingJobAction = "HOUSEKEEPING_JOB";
export const housekeepingHealthyWithinHours = 26;

export type HousekeepingRunInput = {
  requestId: string;
  startedAt: Date;
  completedAt: Date;
} & (
  | { status: "SUCCEEDED"; result: HousekeepingResult }
  | { status: "FAILED"; errorCode: string; errorMessage: string }
);

export type HousekeepingRunSummary = {
  status: "SUCCEEDED" | "FAILED";
  completedAt: Date;
  stale: boolean;
  result: HousekeepingResult | null;
  errorMessage: string | null;
};

export async function recordHousekeepingRun(input: HousekeepingRunInput) {
  const common = {
    status: input.status,
    started_at: input.startedAt.toISOString(),
    completed_at: input.completedAt.toISOString(),
    duration_ms: Math.max(0, input.completedAt.getTime() - input.startedAt.getTime()),
  };
  const safeChanges = input.status === "SUCCEEDED"
    ? { ...common, result: input.result }
    : { ...common, error_code: input.errorCode, error_message: input.errorMessage.slice(0, 500) };
  const sql = database();
  await sql`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (null, ${housekeepingJobAction}, 'AUTOMATION', 'housekeeping', ${sql.json(safeChanges as never)}, ${input.requestId})
  `;
}

/** The latest run, for the Admin dashboard. Requires an Admin actor (activity log RLS). */
export async function lastHousekeepingRun(tx: TransactionSql, evaluatedAt = new Date()): Promise<HousekeepingRunSummary | null> {
  const rows = await tx<Array<{ safe_changes: Record<string, unknown> }>>`
    select safe_changes from app.activity_logs
    where action = ${housekeepingJobAction} and resource_type = 'AUTOMATION' and resource_id = 'housekeeping'
    order by created_at desc, id desc
    limit 1
  `;
  const payload = rows[0]?.safe_changes;
  if (!payload) return null;
  const completedAt = new Date(String(payload.completed_at));
  if (Number.isNaN(completedAt.getTime())) return null;
  return {
    status: payload.status === "SUCCEEDED" ? "SUCCEEDED" : "FAILED",
    completedAt,
    stale: evaluatedAt.getTime() - completedAt.getTime() > housekeepingHealthyWithinHours * 3_600_000,
    result: (payload.result as HousekeepingResult | undefined) ?? null,
    errorMessage: typeof payload.error_message === "string" ? payload.error_message : null,
  };
}
