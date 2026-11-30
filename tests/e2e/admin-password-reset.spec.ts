import { expect, test, type Page } from "@playwright/test";

import { adminEmail, adminPassword, login, logout, origin, registerReporter } from "./helpers";

/** A mutation whose rejection the test inspects, unlike `mutate`, which expects success. */
async function post(page: Page, path: string, body: unknown) {
  const csrf = (await (await page.request.get("/api/v1/auth/csrf")).json()).data.csrf_token as string;
  return page.request.post(path, { data: body, headers: { "x-csrf-token": csrf, "idempotency-key": crypto.randomUUID(), origin } });
}

/** The account's row in the Admin list, with its action buttons. */
const accountRow = (page: Page, email: string) => page.getByRole("row")
  .filter({ hasText: email })
  .filter({ has: page.getByRole("button", { name: "Nonaktifkan" }) });

test("Administrator mereset kata sandi yang terlupa, lalu pemilik akun membuat kata sandi baru", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(150_000);

  // A reporter has an account and forgets its password.
  const reporter = await registerReporter(page, "lupa-sandi");
  await logout(page);

  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app/admin");
  const search = page.getByLabel("Cari akun");

  // Admins change their own password on the profile page, not through a reset.
  await search.fill(adminEmail!);
  const own = accountRow(page, adminEmail!);
  await expect(own).toBeVisible();
  await expect(own.getByRole("button", { name: "Reset kata sandi" })).toHaveCount(0);
  const me = (await (await page.request.get("/api/v1/auth/me")).json()).data.user as { id: string };
  const self = await post(page, `/api/v1/admin/users/${me.id}/reset-credentials`, { reason: "Mencoba mereset akun sendiri" });
  expect(self.status()).toBe(403);
  expect((await self.json()).error.code).toBe("SELF_CREDENTIALS_RESET_FORBIDDEN");
  // uuid input ignores case, so the guard must hold for the same id written in capitals too.
  const shouted = await post(page, `/api/v1/admin/users/${me.id.toUpperCase()}/reset-credentials`, { reason: "Mencoba mereset akun sendiri" });
  expect(shouted.status()).toBe(403);
  expect((await shouted.json()).error.code).toBe("SELF_CREDENTIALS_RESET_FORBIDDEN");

  // The Admin resets the reporter's password with a reason and gets a temporary one, shown once.
  await search.fill(reporter.email);
  const row = accountRow(page, reporter.email);
  await row.getByRole("button", { name: "Reset kata sandi" }).click();
  const dialog = page.getByRole("dialog", { name: "Reset kata sandi Pelapor lupa-sandi" });
  const form = dialog.getByRole("form", { name: "Reset kata sandi Pelapor lupa-sandi" });
  await expect(form.getByLabel("Alasan dan cara memastikan identitas")).toBeFocused();
  await form.getByLabel("Alasan dan cara memastikan identitas").fill("Lupa kata sandi, identitas dicek dengan kartu mahasiswa");
  const answer = page.waitForResponse((response) => response.url().endsWith("/reset-credentials") && response.request().method() === "POST");
  await form.getByRole("button", { name: "Reset sekarang" }).click();
  const reset = (await (await answer).json()).data as { user_id: string; temporary_password: string };
  const notice = dialog.getByRole("status").filter({ hasText: "Kata sandi sementara dibuat" });
  await expect(notice).toContainText(reset.temporary_password);
  await expect(notice.getByRole("button", { name: "Salin kata sandi" })).toBeFocused();
  await expect(row).toContainText("Wajib ganti kata sandi");
  await notice.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toHaveCount(0);
  await logout(page);

  // The old password stops working; the temporary one leads straight to choosing a new password.
  await page.goto("/login");
  await expect(page.getByText("Lupa kata sandi? Hubungi Administrator SIPEKA")).toBeVisible();
  await page.getByLabel("Email").fill(reporter.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(reporter.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email atau kata sandi tidak cocok." })).toBeVisible();
  await page.getByLabel("Kata sandi", { exact: true }).fill(reset.temporary_password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.getByRole("heading", { name: "Ganti kata sandi sementara" })).toBeVisible();
  const chosen = `Baru-${Date.now()}-aA1!`;
  await page.getByLabel("Kata sandi baru").fill(chosen);
  await page.getByLabel("Ulangi kata sandi").fill(chosen);
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await logout(page);
  await login(page, reporter.email, chosen);
  await logout(page);

  // The Admin sees that the change is done, and the reset is in the activity log.
  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app/admin");
  await page.getByLabel("Cari akun").fill(reporter.email);
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("Wajib ganti kata sandi");
  await page.goto("/app/admin/activity?category=admin");
  await expect(page.locator("li", { hasText: "Kata sandi akun direset" }).filter({ hasText: reset.user_id.slice(0, 8) }).first()).toBeVisible();
});
