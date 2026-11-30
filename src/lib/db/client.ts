import "server-only";

import postgres, { type Sql } from "postgres";

import { serverEnv } from "@/lib/config/env";

declare global {
  var __fixflowDatabase: Sql | undefined;
}

export function database(): Sql {
  if (globalThis.__fixflowDatabase) return globalThis.__fixflowDatabase;

  const env = serverEnv();
  const isLocal = /localhost|127\.0\.0\.1/.test(env.DATABASE_URL);
  const client = postgres(env.DATABASE_URL, {
    max: env.DB_POOL_MAX,
    prepare: false,
    connect_timeout: 10,
    idle_timeout: 20,
    max_lifetime: 60 * 10,
    ssl: isLocal ? false : "require",
  });

  // One pool per server instance in every environment. Creating a pool per call
  // opens fresh TLS connections on each request and exhausts the Supabase pooler.
  globalThis.__fixflowDatabase = client;
  return client;
}

// Errors that mean the connection, not the query, is broken. The Supabase pooler
// answers XX000 on every query of a client connection it no longer serves, while
// postgres.js keeps reusing that socket, so the instance fails until it is recycled.
const brokenConnection = new Set([
  "XX000", "57P01", "57P02", "57P03", "08000", "08003", "08006",
  "CONNECTION_CLOSED", "CONNECTION_DESTROYED", "CONNECTION_ENDED", "CONNECT_TIMEOUT",
  "ECONNRESET", "ECONNREFUSED", "EPIPE", "ETIMEDOUT",
]);

export function isBrokenConnection(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && brokenConnection.has(String(error.code));
}

/** Drops this instance's pool so the next query opens fresh connections. */
export function resetDatabase() {
  const stale = globalThis.__fixflowDatabase;
  globalThis.__fixflowDatabase = undefined;
  stale?.end({ timeout: 0 }).catch(() => undefined);
}

/**
 * Runs database work, and once more on a fresh pool when the connection itself was
 * broken. A pooler refusal happens before the statement runs and a failed
 * transaction is rolled back, so the retry does not repeat work; mutations also
 * carry idempotency keys.
 */
export async function withDatabaseRetry<T>(run: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    return await run(database());
  } catch (error) {
    if (!isBrokenConnection(error)) throw error;
    console.warn("Database connection broken; retrying on a fresh pool", { code: (error as { code?: unknown }).code });
    resetDatabase();
    return run(database());
  }
}
