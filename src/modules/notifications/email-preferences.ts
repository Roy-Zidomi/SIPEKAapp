import "server-only";

import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";

export const emailPreferenceSchema = z.object({ enabled: z.boolean() });

export type EmailPreference = { enabled: boolean; email: string };

/** Off until the person turns it on. */
export async function readEmailPreference(tx: TransactionSql, actor: Actor): Promise<EmailPreference> {
  const rows = await tx<Array<{ email_enabled: boolean }>>`
    select email_enabled from app.notification_preferences where user_id = ${actor.id}
  `;
  return { enabled: rows[0]?.email_enabled ?? false, email: actor.email };
}

/** Records the person's choice; each change is audited as their consent or its withdrawal. */
export async function setEmailPreference(
  tx: TransactionSql,
  actor: Actor,
  enabled: boolean,
  requestId: string,
): Promise<EmailPreference> {
  const current = await readEmailPreference(tx, actor);
  if (current.enabled === enabled) return current;
  await tx`
    insert into app.notification_preferences (user_id, email_enabled)
    values (${actor.id}, ${enabled})
    on conflict (user_id) do update set email_enabled = excluded.email_enabled
  `;
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${enabled ? "EMAIL_NOTIFICATIONS_ENABLED" : "EMAIL_NOTIFICATIONS_DISABLED"}, 'user', ${actor.id},
      ${tx.json({ email_enabled: enabled })}, ${requestId})
  `;
  return { enabled, email: actor.email };
}
