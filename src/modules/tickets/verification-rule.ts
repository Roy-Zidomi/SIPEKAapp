import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export const verificationRuleSchema = z.object({
  separate_result_verifier: z.boolean(),
  reason: z.string().trim().min(3).max(1000),
});

export type VerificationRule = { separate_result_verifier: boolean; active_coordinators: number };

/**
 * Whether the person who recorded a result may not verify it. Only coordinators
 * record results for vendors, so in practice this is the four-eyes rule for
 * vendor work.
 */
export async function verificationRule(tx: TransactionSql): Promise<VerificationRule> {
  const rows = await tx<Array<VerificationRule>>`
    select coalesce((select separate_result_verifier from app.service_settings where id = 1), false) as separate_result_verifier,
      (select count(*)::int from app.users u join app.roles role on role.id = u.role_id
        where role.code = 'COORDINATOR' and u.is_active) as active_coordinators
  `;
  return rows[0];
}

export async function updateVerificationRule(
  tx: TransactionSql,
  actor: Actor,
  input: z.infer<typeof verificationRuleSchema>,
  requestId: string,
) {
  const rows = await tx`
    update app.service_settings
    set separate_result_verifier = ${input.separate_result_verifier}, updated_by = ${actor.id}, updated_at = clock_timestamp()
    where id = 1
    returning id
  `;
  if (!rows[0]) throw new ApiError(503, "SERVICE_NOT_CONFIGURED", "Pengaturan layanan belum dibuat.");
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, 'VERIFICATION_RULE_UPDATED', 'service_settings', 'separate_result_verifier',
      ${tx.json({ separate_result_verifier: input.separate_result_verifier, reason: input.reason } as never)}, ${requestId})
  `;
  return verificationRule(tx);
}

/** Refuses when the rule is on and the verifier recorded the result themselves. */
export async function assertMayVerify(tx: TransactionSql, actor: Pick<Actor, "id">, recordedBy: string) {
  if (recordedBy !== actor.id) return;
  if (!(await verificationRule(tx)).separate_result_verifier) return;
  throw new ApiError(
    403,
    "SEPARATE_VERIFIER_REQUIRED",
    "Hasil ini Anda catat sendiri. Sesuai aturan layanan, verifikasi dilakukan Koordinator lain.",
  );
}
