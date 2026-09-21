import { describe, expect, it } from "vitest";

import { ApiError, normalizeError } from "@/lib/http/api-error";
import { parsePagination } from "@/lib/http/pagination";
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
});
