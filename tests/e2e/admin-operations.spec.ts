import { expect, test, type Page } from "@playwright/test";

import { adminEmail, adminPassword, login, mutate } from "./helpers";

const tultBuildingId = "10000000-0000-4000-8000-000000000003";

/** A room and bookable resource of its own, so the test never changes rooms other tests book. */
async function createTestResource(page: Page) {
  const run = Date.now().toString(36).toUpperCase();
  const room = await mutate<{ id: string }>(page, "/api/v1/admin/master-data/rooms", {
    building_id: tultBuildingId, code: `E2E-${run}`, name: `Ruang E2E ${run}`,
  });
  const name = `Ruang Booking E2E ${run}`;
  const resource = await mutate<{ id: string }>(page, "/api/v1/admin/bookable-resources", {
    room_id: room.id, code: `BOOK-E2E-${run}`, name, resource_type: "ROOM", capacity: 20,
    min_duration_minutes: 30, max_duration_minutes: 240, lead_time_minutes: 60, feature_ids: [],
  });
  return { roomId: room.id, resourceId: resource.id, name };
}

test("Admin mengatur aturan ruang booking lalu menutup dan membuka kembali jadwalnya", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(90_000);

  await login(page, adminEmail!, adminPassword!);
  const { roomId, resourceId, name } = await createTestResource(page);

  await page.goto("/app/admin/services");
  await page.locator("li", { hasText: name }).getByRole("link", { name: "Kelola aturan & penutupan" }).click();
  await page.waitForURL(`**/app/admin/services/resources/${resourceId}`);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.getByLabel("Kapasitas (orang)").fill("15");
  await page.getByRole("checkbox", { name: "Sabtu" }).uncheck();
  await expect(page.getByLabel("Jam buka Sabtu")).toBeDisabled();
  await page.getByLabel("Jam tutup Senin").fill("17:00");
  await page.getByLabel("Alasan perubahan").fill("Penataan ulang kursi dari pengujian E2E");
  await page.getByRole("button", { name: "Simpan aturan" }).click();
  await expect(page.getByText("Aturan ruang disimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Kapasitas (orang)")).toHaveValue("15");
  await expect(page.getByRole("checkbox", { name: "Sabtu" })).not.toBeChecked();
  await expect(page.getByLabel("Jam tutup Senin")).toHaveValue("17:00");

  const day = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Mulai", { exact: true }).fill(`${day}T08:00`);
  await page.getByLabel("Selesai", { exact: true }).fill(`${day}T12:00`);
  await page.getByLabel("Alasan (ditampilkan di jadwal ruang)").fill("Dipakai ujian dari pengujian E2E");
  await page.getByRole("button", { name: "Tutup ruang" }).click();
  await expect(page.getByText("Penutupan disimpan.")).toBeVisible();
  const closure = page.locator("li", { hasText: "Dipakai ujian dari pengujian E2E" });
  await expect(closure).toBeVisible();
  await expect(page.getByRole("link", { name: /Penutupan jadwal · 1/ })).toBeVisible();

  await closure.getByRole("button", { name: "Hapus" }).click();
  await page.getByRole("dialog", { name: "Hapus penutupan ini?" }).getByRole("button", { name: "Hapus penutupan" }).click();
  await expect(page.getByText("Penutupan dihapus.")).toBeVisible();
  await expect(page.getByText("Tidak ada penutupan yang sedang berlaku atau dijadwalkan.")).toBeVisible();

  // Out of the catalog again, so later booking tests never land on this room.
  await mutate(page, `/api/v1/admin/bookable-resources/${resourceId}`, { is_active: false, reason: "Selesai pengujian E2E" }, "PATCH");
  await mutate(page, `/api/v1/admin/master-data/rooms/${roomId}`, { is_active: false, reason: "Selesai pengujian E2E" }, "PATCH");
});

test("Admin menelusuri log aktivitas per kategori dan pelaku", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(60_000);

  await login(page, adminEmail!, adminPassword!);
  const run = Date.now().toString(36).toUpperCase();
  const room = await mutate<{ id: string }>(page, "/api/v1/admin/master-data/rooms", {
    building_id: tultBuildingId, code: `LOG-${run}`, name: `Ruang Log ${run}`,
  });

  await page.goto("/app/admin");
  await page.getByRole("link", { name: "Log aktivitas" }).first().click();
  await page.waitForURL("**/app/admin/activity");
  await page.getByLabel("Kategori").selectOption({ label: "Akun, data induk & pengaturan" });
  await page.getByLabel("Pelaku").fill("Administrator SIPEKA");
  await page.getByRole("button", { name: "Terapkan" }).click();
  await page.waitForURL(/category=admin/);

  const entry = page.locator("li", { hasText: "Data induk ditambahkan" }).filter({ hasText: room.id.slice(0, 8) });
  await expect(entry).toBeVisible();
  await expect(entry).toContainText("Administrator SIPEKA");
  await expect(entry).toContainText("Ruangan");
  await entry.getByText("Rincian perubahan").click();
  await expect(entry.locator("pre")).toContainText("building_id");

  await page.getByLabel("Kategori").selectOption({ label: "Job otomatis" });
  await page.getByRole("button", { name: "Terapkan" }).click();
  await page.waitForURL(/category=automation/);
  await expect(page.locator("li", { hasText: "Data induk ditambahkan" })).toHaveCount(0);

  await mutate(page, `/api/v1/admin/master-data/rooms/${room.id}`, { is_active: false, reason: "Selesai pengujian E2E" }, "PATCH");
});
