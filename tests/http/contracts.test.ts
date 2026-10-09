import { describe, expect, it, vi } from "vitest";

import { ApiError, normalizeError } from "@/lib/http/api-error";
import { pageFromParam, parsePagination, toPage } from "@/lib/http/pagination";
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

  it("membaca nomor halaman daftar dengan aman dan menyusun total dari count(*) over()", () => {
    expect(pageFromParam(undefined)).toEqual({ page: 1, page_size: 25, offset: 0 });
    expect(pageFromParam("3")).toEqual({ page: 3, page_size: 25, offset: 50 });
    expect(pageFromParam("-4").page).toBe(1);
    expect(pageFromParam("abc").page).toBe(1);
    expect(pageFromParam("999999").page).toBe(10_000);

    const page = toPage([{ id: "a", total_count: 42 }, { id: "b", total_count: 42 }], pageFromParam("2"));
    expect(page).toEqual({ items: [{ id: "a" }, { id: "b" }], page: 2, page_size: 25, total: 42 });
    expect(toPage([], pageFromParam("9")).total).toBe(0);
  });

  it("memetakan ID path yang bukan UUID menjadi 404, bukan 500", () => {
    expect(normalizeError(Object.assign(new Error("invalid input syntax for type uuid"), { code: "22P02" }))).toEqual(
      expect.objectContaining({ status: 404, code: "NOT_FOUND" }),
    );
  });

  it("tidak membocorkan nama variabel env yang salah sebagai error validasi", async () => {
    vi.resetModules();
    vi.stubEnv("CRON_SECRET", "terlalu-pendek");
    try {
      const { serverEnv } = await import("@/lib/config/env");
      let thrown: unknown;
      try {
        serverEnv();
      } catch (error) {
        thrown = error;
      }
      expect(normalizeError(thrown)).toEqual(expect.objectContaining({ status: 500, code: "INTERNAL_ERROR" }));
      expect(normalizeError(thrown).fieldErrors).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("memakai ulang token CSRF dari cookie agar request paralel tidak saling membatalkan", async () => {
    const { GET } = await import("@/app/api/v1/auth/csrf/route");
    const token = "a".repeat(43);
    const reused = await GET(new Request("http://127.0.0.1:3000/api/v1/auth/csrf", { headers: { cookie: `fixflow_csrf=${token}` } }));
    expect((await reused.json()).data.csrf_token).toBe(token);

    const fresh = await GET(new Request("http://127.0.0.1:3000/api/v1/auth/csrf", { headers: { cookie: "fixflow_csrf=rusak" } }));
    expect((await fresh.json()).data.csrf_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("hanya menerima bearer secret job yang sama persis", () => {
    const secret = "cron-secret-yang-panjang-dan-acak-1234567890";
    expect(matchesBearerSecret(`Bearer ${secret}`, secret)).toBe(true);
    expect(matchesBearerSecret(`Bearer ${secret}-salah`, secret)).toBe(false);
    expect(matchesBearerSecret(secret, secret)).toBe(false);
    expect(matchesBearerSecret(null, secret)).toBe(false);
  });
});
