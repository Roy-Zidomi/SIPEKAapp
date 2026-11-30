import "server-only";

import postgres, { type Sql } from "postgres";

import { serverEnv } from "@/lib/config/env";

declare global {
  var __fixflowDatabase: Sql | undefined;
}

/**
 * Port 5432 on the Supabase pooler is session mode: every client connection holds a
 * server connection, and the project allows only pool_size (15) of them. Serverless
 * instances each open their own pool, so bursts of requests run out and the pooler
 * refuses them (EMAXCONNSESSION). Port 6543 is transaction mode, which shares server
 * connections between statements; it suits this client because prepare is off.
 */
export function poolerUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith(".pooler.supabase.com") || parsed.port !== "5432") return url;
    parsed.port = "6543";
    return parsed.toString();
  } catch {
    return url;
  }
}

export function database(): Sql {
  if (globalThis.__fixflowDatabase) return globalThis.__fixflowDatabase;

  const env = serverEnv();
  const isLocal = /localhost|127\.0\.0\.1/.test(env.DATABASE_URL);
  const url = poolerUrl(env.DATABASE_URL);
  if (url !== env.DATABASE_URL) console.warn("DATABASE_URL uses the session pooler (5432); connecting through transaction mode (6543)");
  const client = postgres(url, {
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
    // A short pause lets a pooler that refused new clients free a slot.
    await new Promise((resolve) => setTimeout(resolve, 150 + Math.random() * 150));
    return run(database());
  }
}
