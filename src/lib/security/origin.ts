import { ApiError } from "@/lib/http/api-error";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function assertTrustedOrigin(request: Request): void {
  if (safeMethods.has(request.method.toUpperCase())) return;

  const origin = request.headers.get("origin");
  const expected = process.env.APP_ORIGIN ?? new URL(request.url).origin;

  if (!origin || origin !== expected) {
    throw new ApiError(403, "UNTRUSTED_ORIGIN", "Asal permintaan tidak diizinkan.");
  }
}
