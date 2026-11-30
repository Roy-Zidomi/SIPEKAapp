import { expect, test } from "@playwright/test";

import { adminEmail, adminPassword, login, logout, registerReporter } from "./helpers";

// Area Umum TULT from seed.sql.
const roomId = "20000000-0000-4000-8000-000000000004";

test("QR ruang membawa pelapor masuk, kembali ke ruangnya, lalu melapor dengan lokasi terisi", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Workflow akun dijalankan satu kali pada project desktop.");
  const account = await registerReporter(page, "qr");
  await logout(page);

  // Signed out: the scan asks to sign in and remembers the room (PRD CLS-F04).
  await page.goto(`/q/${roomId}`);
  await page.waitForURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe(`/app/readiness/${roomId}`);
  await expect(page.getByText("Masuk untuk melihat status ruang yang Anda pindai")).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(`**/app/readiness/${roomId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Area Umum TULT" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ada masalah di ruang ini?" })).toBeVisible();
  // Ordinary users see the room's condition, never the internal check.
  await expect(page.getByRole("heading", { name: "Hasil pemeriksaan internal" })).toHaveCount(0);

  await page.getByRole("link", { name: "Laporkan kerusakan" }).click();
  await page.waitForURL(`**/app/tickets/new?room=${roomId}`);
  await expect(page.locator("#room_id")).toHaveValue(roomId);

  // Signed in: the scan opens the room directly.
  await page.goto(`/q/${roomId}`);
  await page.waitForURL(`**/app/readiness/${roomId}`);
});

test("Admin mencetak label QR ruang dari halaman ruangnya", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow admin dijalankan satu kali pada project desktop.");
  await login(page, adminEmail!, adminPassword!);

  await page.goto(`/app/readiness/${roomId}`);
  await page.getByRole("link", { name: "Cetak label QR ruang ini" }).click();
  await page.waitForURL(`**/app/admin/qr?room=${roomId}`);
  const labels = page.getByRole("list", { name: "Label QR" });
  await expect(labels.getByRole("listitem")).toHaveCount(1);
  await expect(labels.getByRole("img", { name: "Kode QR Area Umum TULT" })).toBeVisible();
  await expect(labels.getByText(`/q/${roomId}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cetak label" })).toBeVisible();
});
