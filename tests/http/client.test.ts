import { afterEach, describe, expect, it, vi } from "vitest";

type Call = { url: string; headers: Record<string, string> };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// Each test gets fresh module state (cached CSRF token and unresolved keys).
async function setup(responses: Array<Response | Error>, csrfTokens = ["token-a"]) {
  vi.resetModules();
  const calls: Call[] = [];
  const csrfQueue = [...csrfTokens];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/v1/auth/csrf") return json(200, { data: { csrf_token: csrfQueue.shift() ?? csrfTokens.at(-1) } });
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const next = responses.shift();
    if (!next || next instanceof Error) throw next ?? new Error("unexpected request");
    return next;
  }));
  const { mutateApi } = await import("@/lib/http/client");
  return { mutateApi, calls };
}

describe("mutateApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("mengirim ulang payload yang hasilnya belum pasti dengan Idempotency-Key yang sama", async () => {
    const { mutateApi, calls } = await setup([
      new TypeError("Failed to fetch"),
      json(201, { data: { id: "booking-1" } }),
      json(201, { data: { id: "booking-2" } }),
    ]);
    const body = { purpose: "Diskusi kelompok" };

    await expect(mutateApi("/api/v1/bookings", body)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    await expect(mutateApi("/api/v1/bookings", body)).resolves.toEqual({ id: "booking-1" });
    await expect(mutateApi("/api/v1/bookings", body)).resolves.toEqual({ id: "booking-2" });

    expect(calls[1].headers["idempotency-key"]).toBe(calls[0].headers["idempotency-key"]);
    expect(calls[2].headers["idempotency-key"]).not.toBe(calls[1].headers["idempotency-key"]);
  });

  it("mengambil token CSRF sekali dan memperbaruinya hanya saat ditolak", async () => {
    const { mutateApi, calls } = await setup([
      json(200, { data: { ok: 1 } }),
      json(403, { error: { code: "CSRF_REJECTED", message: "Token keamanan tidak cocok." } }),
      json(200, { data: { ok: 2 } }),
    ], ["token-a", "token-b"]);

    await mutateApi("/api/v1/notifications/1/read", {});
    await expect(mutateApi("/api/v1/notifications/2/read", {})).resolves.toEqual({ ok: 2 });

    expect(calls.map((call) => call.headers["x-csrf-token"])).toEqual(["token-a", "token-a", "token-b"]);
  });

  it("menampilkan pesan yang dapat dibaca saat gateway membalas HTML", async () => {
    const { mutateApi } = await setup([new Response("<html>Gateway Timeout</html>", { status: 504 })]);

    await expect(mutateApi("/api/v1/tickets", {})).rejects.toMatchObject({ code: "REQUEST_FAILED" });
  });
});
