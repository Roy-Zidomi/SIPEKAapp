import "server-only";

import { createHmac } from "node:crypto";

import { serverEnv } from "@/lib/config/env";
import { withDatabaseRetry } from "@/lib/db/client";
import { ApiError } from "@/lib/http/api-error";

export async function enforceRateLimit(scope: string, action: string, limit: number, windowSeconds: number) {
  const hash = createHmac("sha256", serverEnv().RATE_LIMIT_HASH_SECRET).update(scope).digest("hex");
  const count = await withDatabaseRetry((sql) => sql.begin(async (tx) => {
    await tx`set local role fixflow_runtime`;
    await tx`delete from app.rate_limit_buckets where key_hash = ${hash} and action = ${action} and expires_at < clock_timestamp()`;
    const rows = await tx<Array<{ request_count: number }>>`
      insert into app.rate_limit_buckets (key_hash, action, window_start, expires_at, request_count)
      values (
        ${hash}, ${action},
        to_timestamp(floor(extract(epoch from clock_timestamp()) / ${windowSeconds}) * ${windowSeconds}),
        to_timestamp(floor(extract(epoch from clock_timestamp()) / ${windowSeconds}) * ${windowSeconds}) + (${windowSeconds} * interval '1 second'),
        1
      )
      on conflict (key_hash, action, window_start)
      do update set request_count = app.rate_limit_buckets.request_count + 1
      returning request_count
    `;
    return rows[0].request_count;
  }));
  if (Number(count) > limit) throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba kembali beberapa saat lagi.");
}

export function requestNetworkScope(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}
