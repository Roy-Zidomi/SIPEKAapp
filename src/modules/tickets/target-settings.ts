import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import type { PriorityTarget } from "@/modules/tickets/targets";

const priorities = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export const priorityTargetsSchema = z.object({
  targets: z.array(z.object({
    priority: z.enum(priorities),
    target_hours: z.number().int().min(1).max(720).nullable(),
    target_working_days: z.number().int().min(1).max(60).nullable(),
  }).refine((target) => (target.target_hours === null) !== (target.target_working_days === null), {
    message: "Isi jam atau hari kerja, salah satu saja.",
  })).length(priorities.length).refine((targets) => new Set(targets.map((target) => target.priority)).size === priorities.length, {
    message: "Setiap prioritas harus diisi tepat sekali.",
  }),
});

export async function listPriorityTargets(tx: TransactionSql): Promise<PriorityTarget[]> {
  return tx<PriorityTarget[]>`
    select priority, target_hours, target_working_days from app.priority_targets
    order by array_position(array['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']::text[], priority::text)
  `;
}

export async function updatePriorityTargets(
  tx: TransactionSql,
  actor: Actor,
  input: z.infer<typeof priorityTargetsSchema>,
  requestId: string,
) {
  for (const target of input.targets) {
    const rows = await tx`
      update app.priority_targets
      set target_hours = ${target.target_hours}, target_working_days = ${target.target_working_days}, updated_by = ${actor.id}
      where priority = ${target.priority}
      returning priority
    `;
    if (!rows[0]) throw new ApiError(404, "PRIORITY_TARGET_NOT_FOUND", "Target prioritas tidak ditemukan.");
  }
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, 'PRIORITY_TARGETS_UPDATED', 'service_settings', 'priority_targets', ${tx.json({ targets: input.targets } as never)}, ${requestId})
  `;
  return listPriorityTargets(tx);
}
