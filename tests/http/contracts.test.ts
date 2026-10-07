import { describe, expect, it, vi } from "vitest";

import { ApiError, normalizeError } from "@/lib/http/api-error";
import { parsePagination } from "@/lib/http/pagination";
import { matchesBearerSecret } from "@/lib/security/bearer-secret";
import { assertTrustedOrigin } from "@/lib/security/origin";

describe("HTTP contracts", () => {
  it("membatasi page_size agar kueri tidak tak terbatas", () => {
    expect(parsePagination(new URLSearchParams()).page_size).toBe(20);
    expect(() => parsePagination(new URLSearchParams("page_size=51"))).toThrow();
  });

  it("menghasilkan error publik generik untuk error tak dikenal", () => {
    expect(normalizeError(new Error("database password leaked"))).toEqual(
      expect.objectContaining({ status: 500, code: "INTERNAL_ERROR" }),
    );
  });

  it("menolak request mutasi tanpa Origin yang sah", () => {
    const request = new Request("https://fixflow.example/api/v1/tickets", { method: "POST" });
    expect(() => assertTrustedOrigin(request)).toThrow(ApiError);
  });

  it("menerima alias localhost dan 127.0.0.1 dengan port yang sama saat lokal", () => {
    const previousOrigin = process.env.APP_ORIGIN;
    process.env.APP_ORIGIN = "http://127.0.0.1:3000";
    try {
      const request = new Request("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
      });
      expect(() => assertTrustedOrigin(request)).not.toThrow();
    } finally {
      if (previousOrigin === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = previousOrigin;
    }
  });

  it("tetap menolak origin lokal dengan port berbeda", () => {
    const previousOrigin = process.env.APP_ORIGIN;
    process.env.APP_ORIGIN = "http://127.0.0.1:3000";
    try {
      const request = new Request("http://localhost:3001/api/v1/auth/register", {
        method: "POST",
        headers: { origin: "http://localhost:3001" },
      });
      expect(() => assertTrustedOrigin(request)).toThrow(ApiError);
    } finally {
      if (previousOrigin === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = previousOrigin;
    }
  });

  it("tidak menerima alias hostname lokal pada production", () => {
    vi.stubEnv("APP_ORIGIN", "http://127.0.0.1:3000");
    vi.stubEnv("NODE_ENV", "production");
    try {
      const request = new Request("http://localhost:3000/api/v1/auth/register", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
      });
      expect(() => assertTrustedOrigin(request)).toThrow(ApiError);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("hanya menerima bearer secret job yang sama persis", () => {
    const secret = "cron-secret-yang-panjang-dan-acak-1234567890";
    expect(matchesBearerSecret(`Bearer ${secret}`, secret)).toBe(true);
    expect(matchesBearerSecret(`Bearer ${secret}-salah`, secret)).toBe(false);
    expect(matchesBearerSecret(secret, secret)).toBe(false);
    expect(matchesBearerSecret(null, secret)).toBe(false);
  });
});
