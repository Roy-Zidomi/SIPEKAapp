import { afterEach, describe, expect, it, vi } from "vitest";

const secret = "x".repeat(32);

describe("database client", () => {
  afterEach(async () => {
    await globalThis.__fixflowDatabase?.end({ timeout: 0 });
    globalThis.__fixflowDatabase = undefined;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("reuses one pool per server instance in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key_value");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test_key_value_123");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@pooler.supabase.com:6543/postgres");
    vi.stubEnv("APP_ORIGIN", "https://sipeka.example.test");
    vi.stubEnv("CSRF_SECRET", secret);
    vi.stubEnv("IDEMPOTENCY_HASH_SECRET", secret);
    vi.stubEnv("RATE_LIMIT_HASH_SECRET", secret);

    const { database } = await import("@/lib/db/client");

    expect(database()).toBe(database());
  });
});
