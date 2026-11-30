import "server-only";

import type { TransactionSql as PostgresTransactionSql } from "postgres";

import type { Actor } from "@/lib/auth/actor";
import { withDatabaseRetry } from "@/lib/db/client";

export type TransactionSql = PostgresTransactionSql;

export async function withActorTransaction<T>(
  actor: Actor,
  run: (tx: TransactionSql) => Promise<T>,
): Promise<T> {
  return withDatabaseRetry((sql) => sql.begin(async (tx) => {
    await tx`set local role fixflow_runtime`;
    await tx`select set_config('app.actor_id', ${actor.id}, true)`;
    return run(tx);
  }) as Promise<T>);
}
