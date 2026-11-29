import { expect, test } from "@playwright/test";

import { activate, adminEmail, adminPassword, login, logout, registerReporter, staffAccount } from "./helpers";

// Rooms from seed.sql; every active room uses the "Kesiapan Ruang Perkuliahan" template.
const gku301 = "20000000-0000-4000-8000-000000000016";
const tultCommonArea = "20000000-0000-4000-8000-000000000004";
const checkFormHeading = "Catat pemeriksaan baru";

test("temuan kritis pemeriksaan kesiapan membuka laporan, dan pelapor hanya melihat status ruangnya", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(120_000);

  await login(page, adminEmail!, adminPassword!);
  const buildings = await (await page.request.get("/api/v1/reference-data?entity=buildings")).json();
  const categories = await (await page.request.get("/api/v1/reference-data?entity=ticket-categories")).json();
  const scope = {
    building: buildings.data.items.find((item: { code: string }) => item.code === "TULT").id as string,
    category: categories.data.items.find((item: { code: string }) => item.code === "ELEKTRIKAL").id as string,
  };
  const coordinator = await staffAccount(page, "COORDINATOR", scope);
  const technician = await staffAccount(page, "TECHNICIAN", scope);
  await logout(page);

  // A technician checks only rooms in the buildings they cover.
  await activate(page, technician);
  await page.goto(`/app/readiness/${tultCommonArea}`);
  await expect(page.getByRole("heading", { name: checkFormHeading })).toBeVisible();
  await page.goto(`/app/readiness/${gku301}`);
  await expect(page.getByRole("heading", { name: "Ruang Kuliah GKU-301" })).toBeVisible();
  await expect(page.getByRole("heading", { name: checkFormHeading })).toHaveCount(0);
  await logout(page);

  // The coordinator finds the room and records a check with a failed critical item (CLS-AC01).
  await activate(page, coordinator);
  await page.goto("/app/readiness");
  await page.getByLabel("Cari ruangan").fill("GKU-301");
  await page.getByRole("button", { name: "Terapkan" }).click();
  await page.getByRole("link", { name: /Ruang Kuliah GKU-301/ }).click();
  await page.waitForURL(`**/app/readiness/${gku301}`);
  await page.getByRole("group", { name: "Penerangan berfungsi" }).getByRole("radio", { name: "Gagal" }).check();
  await page.getByLabel("Catatan untuk Penerangan berfungsi").fill("Dua lampu utama padam di sisi jendela.");
  await page.getByLabel("Catatan ringkas pemeriksaan").fill("Pemeriksaan pagi sebelum kuliah pertama.");
  await page.getByRole("button", { name: "Simpan pemeriksaan" }).click();
  await expect(page.getByText("Pemeriksaan tersimpan. 1 laporan kritis dibuat otomatis.")).toBeVisible();
  await expect(page.locator(".badge", { hasText: "Belum siap" }).first()).toBeVisible();
  const reportLink = page.getByRole("link", { name: /^Buka laporan SIPEKA-/ });
  const reportNumber = (await reportLink.innerText()).replace("Buka laporan ", "").trim();
  await reportLink.click();
  await expect(page.getByRole("heading", { level: 1, name: "Temuan kesiapan: Penerangan berfungsi" })).toBeVisible();
  await logout(page);

  // A reporter sees the room's condition and the open report, never the internal check (CLS-AC02).
  await registerReporter(page, "kesiapan");
  await page.goto(`/app/readiness/${gku301}`);
  await expect(page.locator(".badge", { hasText: "Belum siap" }).first()).toBeVisible();
  await expect(page.getByText("Berlaku sampai")).toBeVisible();
  await expect(page.getByText(reportNumber)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hasil pemeriksaan internal" })).toHaveCount(0);
  await expect(page.getByText("Dua lampu utama padam")).toHaveCount(0);
  await expect(page.getByText("Pemeriksaan pagi sebelum kuliah pertama")).toHaveCount(0);
  await expect(page.getByText(/Diperiksa oleh/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: checkFormHeading })).toHaveCount(0);
});
