import { randomBytes } from "node:crypto";

import { apiSuccess, requestId } from "@/lib/http/response";
import { csrfCookieName } from "@/lib/security/csrf";

export async function GET(request: Request) {
  const id = requestId(request);
  const token = randomBytes(32).toString("base64url");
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
