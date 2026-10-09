import { randomBytes } from "node:crypto";

import { apiSuccess, requestId } from "@/lib/http/response";
import { csrfCookieName, existingCsrfToken } from "@/lib/security/csrf";

export async function GET(request: Request) {
  const id = requestId(request);
  // Reuse the current token: issuing a new one on every call let concurrent
  // mutations (several tabs or forms) overwrite each other's cookie and fail.
  const token = existingCsrfToken(request) ?? randomBytes(32).toString("base64url");
  const response = apiSuccess({ csrf_token: token }, 200, id);
  response.cookies.set(csrfCookieName, token, {
    httpOnly: false,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return response;
}
