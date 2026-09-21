import { timingSafeEqual } from "node:crypto";

import { ApiError } from "@/lib/http/api-error";

export const csrfCookieName = "fixflow_csrf";

function cookieValue(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
}

export function assertCsrf(request: Request): void {
  const cookie = cookieValue(request, csrfCookieName);
  const header = request.headers.get("x-csrf-token") ?? undefined;
  if (!cookie || !header) throw new ApiError(403, "CSRF_REJECTED", "Token keamanan tidak tersedia.");

  const left = Buffer.from(cookie);
  const right = Buffer.from(header);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new ApiError(403, "CSRF_REJECTED", "Token keamanan tidak cocok.");
  }
}
