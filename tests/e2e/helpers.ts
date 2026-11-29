import { expect, type Page } from "@playwright/test";

export const adminEmail = process.env.E2E_ADMIN_EMAIL;
export const adminPassword = process.env.E2E_ADMIN_PASSWORD;
export const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000").origin;
// Each sign-in or registration comes from its own documentation-range address
// (TEST-NET-2 or TEST-NET-3). One address per worker let the tests sharing that
// worker exhaust its login limit (10 per 15 minutes) and fail with 429.
function testNetwork() {
  const block = Math.random() < 0.5 ? "198.51.100" : "203.0.113";
  return `${block}.${Math.floor(Math.random() * 254) + 1}`;
}

export async function login(page: Page, email: string, password: string) {
  const response = await page.request.post("/api/v1/auth/login", {
    data: { email, password },
    headers: { origin, "x-forwarded-for": testNetwork() },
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
    headers: { origin, "x-forwarded-for": testNetwork() },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return { email, password };
}

/** Creates a coordinator or technician as the signed-in Admin; technicians get one building and one category. */
export async function staffAccount(page: Page, role: "COORDINATOR" | "TECHNICIAN", scope: { building: string; category: string }) {
  const run = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const email = `${role.toLowerCase()}.${run}@example.test`;
  const created = await mutate<{ user: { id: string }; temporary_password: string }>(page, "/api/v1/admin/users", {
    display_name: `${role} E2E`, email, role,
    building_ids: role === "TECHNICIAN" ? [scope.building] : [],
    ticket_category_ids: role === "TECHNICIAN" ? [scope.category] : [],
  });
  return { email, password: created.temporary_password, id: created.user.id };
}

/** Signs in with the temporary password and replaces it, as a new staff member must. */
export async function activate(page: Page, account: { email: string; password: string }) {
  await login(page, account.email, account.password);
  const password = `Aktif-${Date.now()}-aA1!`;
  await mutate(page, "/api/v1/auth/password", { password, confirmation: password });
  account.password = password;
}
