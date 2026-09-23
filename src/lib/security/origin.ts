import { ApiError } from "@/lib/http/api-error";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const localHostnames = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isEquivalentLocalDevelopmentOrigin(origin: string, expected: string): boolean {
  if (process.env.NODE_ENV === "production") return false;

  try {
    const actualUrl = new URL(origin);
    const expectedUrl = new URL(expected);
    return actualUrl.protocol === expectedUrl.protocol
      && actualUrl.port === expectedUrl.port
      && localHostnames.has(actualUrl.hostname)
      && localHostnames.has(expectedUrl.hostname);
  } catch {
    return false;
  }
}

export function assertTrustedOrigin(request: Request): void {
  if (safeMethods.has(request.method.toUpperCase())) return;

  const origin = request.headers.get("origin");
  const expected = new URL(process.env.APP_ORIGIN ?? request.url).origin;

  if (!origin || (origin !== expected && !isEquivalentLocalDevelopmentOrigin(origin, expected))) {
    throw new ApiError(403, "UNTRUSTED_ORIGIN", "Asal permintaan tidak diizinkan.");
  }
}
