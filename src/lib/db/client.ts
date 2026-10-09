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
