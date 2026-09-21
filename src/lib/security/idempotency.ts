import "server-only";

import { createHmac } from "node:crypto";
import { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import { serverEnv } from "@/lib/config/env";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";

export type CommandResult<T> = { status: number; data: T; replayed?: boolean };

export function idempotencyKey(request: Request): string {
  const result = z.uuid().safeParse(request.headers.get("idempotency-key"));
  if (!result.success) {
    throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Header Idempotency-Key berupa UUID wajib dikirim.");
  }
  return result.data;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function hashPayload(payload: unknown) {
  return createHmac("sha256", serverEnv().IDEMPOTENCY_HASH_SECRET).update(canonical(payload)).digest("hex");
}

export async function runIdempotent<T>(
  tx: TransactionSql,
  actor: Actor,
  operation: string,
  key: string,
  payload: unknown,
  execute: () => Promise<CommandResult<T>>,
  ttlSeconds = 60 * 60 * 24,
): Promise<CommandResult<T>> {
  const requestHash = hashPayload(payload);
  await tx`
    delete from app.idempotency_keys
    where actor_id = ${actor.id} and operation = ${operation} and key = ${key} and expires_at <= clock_timestamp()
  `;
  const existing = await tx<Array<{ request_hash: string; response_status: number; response_data: T }>>`
    select request_hash, response_status, response_data
    from app.idempotency_keys
    where actor_id = ${actor.id} and operation = ${operation} and key = ${key}
    for update
  `;

  if (existing[0]) {
    if (existing[0].request_hash !== requestHash) {
      throw new ApiError(409, "IDEMPOTENCY_MISMATCH", "Kunci percobaan ulang telah dipakai untuk data berbeda.");
    }
    return { status: existing[0].response_status, data: existing[0].response_data, replayed: true };
  }

  const result = await execute();
  await tx`
    insert into app.idempotency_keys
      (actor_id, key, operation, request_hash, response_status, response_data, expires_at)
    values
      (${actor.id}, ${key}, ${operation}, ${requestHash}, ${result.status}, ${tx.json(result.data as never)}, clock_timestamp() + (${ttlSeconds} * interval '1 second'))
  `;
  return result;
}
