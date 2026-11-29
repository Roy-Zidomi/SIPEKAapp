import { describe, expect, it } from "vitest";

import { safeReturnPath } from "@/lib/http/return-path";

describe("safeReturnPath", () => {
  it("menerima halaman di dalam aplikasi", () => {
    expect(safeReturnPath("/app")).toBe("/app");
    expect(safeReturnPath("/app/readiness/20000000-0000-4000-8000-000000000004")).toBe("/app/readiness/20000000-0000-4000-8000-000000000004");
    expect(safeReturnPath("/app/tickets?status=OPEN")).toBe("/app/tickets?status=OPEN");
    expect(safeReturnPath("/app/tickets#komentar")).toBe("/app/tickets");
  });

  it("menolak tujuan di luar aplikasi dan trik pengalihan", () => {
    for (const value of [
      undefined, null, 42, "", "app", "/", "/login", "/apple", "/app-evil",
      "https://evil.example/app", "//evil.example/app", "/app//evil.example", "/\\evil.example",
      "/app/\\evil.example", "/app/../login", "/app/%2e%2e/login", "/app/x\nLocation: /evil", "/app/ x",
      `/app/${"a".repeat(300)}`,
    ]) {
      expect(safeReturnPath(value), String(value)).toBeNull();
    }
  });
});
