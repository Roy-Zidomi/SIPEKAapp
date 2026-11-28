import { expect, type Page } from "@playwright/test";

export const adminEmail = process.env.E2E_ADMIN_EMAIL;
export const adminPassword = process.env.E2E_ADMIN_PASSWORD;
export const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000").origin;
// One documentation-range address per run keeps the login rate limit per test run.
const testNetwork = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

export async function login(page: Page, email: string, password: string) {
  const response = await page.request.post("/api/v1/auth/login", {
    data: { email, password },
    headers: { origin, "x-forwarded-for": testNetwork },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

export async function mutate<T>(page: Page, path: string, body: unknown, method = "POST"): Promise<T> {
  const csrfResponse = await page.request.get("/api/v1/auth/csrf");
  const csrfBody = await csrfResponse.json();
  const response = await page.request.fetch(path, {
    method,
    data: body,
    headers: {
      "x-csrf-token": csrfBody.data.csrf_token,
      "idempotency-key": crypto.randomUUID(),
      origin,
    },
  });
  const payload = response.status() === 204 ? undefined : await response.json();
  expect(response.ok(), JSON.stringify(payload)).toBe(true);
  return payload?.data as T;
}

export async function logout(page: Page) {
  await mutate(page, "/api/v1/auth/logout", {});
}

/** Registers a reporter through the public endpoint; the page is signed in afterwards. */
export async function registerReporter(page: Page, label: string) {
  const run = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const email = `${label}.${run}@example.test`;
  const password = `E2E-${label}-${run}-aA1!`;
  const response = await page.request.post("/api/v1/auth/register", {
    data: { display_name: `Pelapor ${label}`, email, password, password_confirmation: password },
    headers: { origin, "x-forwarded-for": testNetwork },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return { email, password };
}
