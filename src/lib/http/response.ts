import { NextResponse } from "next/server";

import { normalizeError } from "@/lib/http/api-error";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function requestId(request: Request): string {
  const incoming = request.headers.get("x-request-id");
  return incoming && uuidPattern.test(incoming) ? incoming : crypto.randomUUID();
}

export function apiSuccess<T>(data: T, status = 200, id = crypto.randomUUID()) {
  return NextResponse.json(
    { data, request_id: id },
    { status, headers: { "cache-control": "private, no-store", "x-request-id": id } },
  );
}

export function apiFailure(error: unknown, id = crypto.randomUUID()) {
  const normalized = normalizeError(error);
  return NextResponse.json(
    {
      error: {
        code: normalized.code,
        message: normalized.message,
        field_errors: normalized.fieldErrors ?? {},
      },
      request_id: id,
    },
    {
      status: normalized.status,
      headers: { "cache-control": "private, no-store", "x-request-id": id },
    },
  );
}
