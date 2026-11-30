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
    vi.stubEnv("IDEMPOTENCY_HASH_SECRET", secret);
    vi.stubEnv("RATE_LIMIT_HASH_SECRET", secret);

    const { database } = await import("@/lib/db/client");

    expect(database()).toBe(database());
  });
});

describe("pooler url", () => {
  it("moves the Supabase session pooler to transaction mode", async () => {
    const { poolerUrl } = await import("@/lib/db/client");
    expect(poolerUrl("postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require"))
      .toBe("postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require");
  });

  it("leaves other urls alone", async () => {
    const { poolerUrl } = await import("@/lib/db/client");
    for (const url of [
      "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
      "postgresql://u:p@db.project.supabase.co:5432/postgres",
      "postgresql://u:p@127.0.0.1:54322/postgres",
    ]) expect(poolerUrl(url)).toBe(url);
  });
});
