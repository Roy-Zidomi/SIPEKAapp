"use client";

type ErrorEnvelope = { error?: { code?: string; message?: string; field_errors?: Record<string, string[]> } };

export class ClientApiError extends Error {
  constructor(public readonly code: string, message: string, public readonly fields: Record<string, string[]> = {}) {
    super(message);
  }
}

async function csrfToken() {
  const response = await fetch("/api/v1/auth/csrf", { cache: "no-store" });
  const body = await response.json() as { data: { csrf_token: string } };
  return body.data.csrf_token;
}

export async function mutateApi<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const csrf = await csrfToken();
  const response = await fetch(path, {
    method,
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrf,
      "idempotency-key": crypto.randomUUID(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = response.status === 204 ? undefined : await response.json();
  if (!response.ok) {
    const envelope = data as ErrorEnvelope;
    throw new ClientApiError(envelope.error?.code ?? "REQUEST_FAILED", envelope.error?.message ?? "Permintaan gagal.", envelope.error?.field_errors);
  }
  return (data as { data: T }).data;
}

export async function getApi<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) {
    const envelope = data as ErrorEnvelope;
    throw new ClientApiError(envelope.error?.code ?? "REQUEST_FAILED", envelope.error?.message ?? "Permintaan gagal.");
  }
  return (data as { data: T }).data;
}
