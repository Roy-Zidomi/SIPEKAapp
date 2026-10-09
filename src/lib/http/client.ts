"use client";

type ErrorEnvelope = { error?: { code?: string; message?: string; field_errors?: Record<string, string[]> } };

export class ClientApiError extends Error {
  constructor(public readonly code: string, message: string, public readonly fields: Record<string, string[]> = {}) {
    super(message);
  }
}

let csrfRequest: Promise<string> | undefined;

function csrfToken(refresh = false) {
  if (refresh || !csrfRequest) {
    const request = fetch("/api/v1/auth/csrf", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ data: { csrf_token: string } }>)
      .then((body) => body.data.csrf_token);
    request.catch(() => { if (csrfRequest === request) csrfRequest = undefined; });
    csrfRequest = request;
  }
  return csrfRequest;
}

const networkError = () => new ClientApiError("NETWORK_ERROR", "Koneksi ke server terputus. Periksa jaringan lalu kirim ulang.");

// A request whose outcome is unknown (network failure or 5xx) keeps its key, so
// resubmitting the same payload replays the stored result instead of creating a
// duplicate. Any definitive response frees the key for the next submission.
const unresolvedKeys = new Map<string, string>();

async function send(path: string, method: string, payload: string | undefined, key: string, csrf: string) {
  return fetch(path, {
    method,
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrf,
      "idempotency-key": key,
    },
    body: payload,
  }).catch(() => { throw networkError(); });
}

export async function mutateApi<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const signature = `${method} ${path} ${payload ?? ""}`;
  const key = unresolvedKeys.get(signature) ?? crypto.randomUUID();
  unresolvedKeys.set(signature, key);

  const csrf = await csrfToken().catch(() => { throw networkError(); });
  let response = await send(path, method, payload, key, csrf);
  if (response.status === 403) {
    const rejected = await response.clone().json().catch(() => undefined) as ErrorEnvelope | undefined;
    // The cookie can expire while the page stays open; CSRF is checked before any work, so a retry is safe.
    if (rejected?.error?.code === "CSRF_REJECTED") {
      const refreshed = await csrfToken(true).catch(() => { throw networkError(); });
      response = await send(path, method, payload, key, refreshed);
    }
  }
  if (response.status < 500) unresolvedKeys.delete(signature);

  // A gateway timeout can answer with HTML, so the body is parsed defensively.
  const data = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    const envelope = (data ?? {}) as ErrorEnvelope;
    throw new ClientApiError(
      envelope.error?.code ?? "REQUEST_FAILED",
      envelope.error?.message ?? "Server sedang bermasalah. Coba kirim ulang beberapa saat lagi.",
      envelope.error?.field_errors,
    );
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
