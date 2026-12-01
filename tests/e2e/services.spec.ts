import { expect, test, type Locator } from "@playwright/test";
import sharp from "sharp";

import { adminEmail, adminPassword, login, logout, mutate, registerReporter } from "./helpers";

const projectorTypeId = "85000000-0000-4000-8000-000000000001";

// The week label changes only once the requested week has loaded.
async function showNextWeek(calendar: Locator) {
  const range = calendar.locator("p", { hasText: ", WIB" });
  await expect(range).toBeVisible();
  const current = await range.innerText();
  await calendar.getByRole("button", { name: "Minggu berikutnya" }).click();
  await expect(range).not.toHaveText(current);
}

test("booking dipilih dari jadwal mingguan lalu disetujui Admin", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(90_000);

  await registerReporter(page, "booking");
  await page.goto("/app/bookings/new");
  const calendar = page.getByRole("region", { name: "Jadwal mingguan" });
  await showNextWeek(calendar);
  await calendar.getByRole("button", { name: /^Pilih / }).first().click();
  await expect(page.getByRole("status")).toContainText("Waktu diisi");
  await page.getByLabel("Tujuan penggunaan").fill("Diskusi kelompok dari pengujian E2E");
  await page.getByRole("button", { name: "Ajukan booking" }).click();
  await page.waitForURL(/\/app\/bookings\/[0-9a-f-]+\?created=1$/);
  const bookingPath = new URL(page.url()).pathname;
  await logout(page);

  await login(page, adminEmail!, adminPassword!);
  await page.goto(bookingPath);
  await page.getByRole("button", { name: "Setujui booking" }).click();
  await page.getByRole("dialog", { name: "Setujui booking ini?" }).getByRole("button", { name: "Setujui" }).click();
  await expect(page.getByText("Booking disetujui.")).toBeVisible();
  await expect(page.locator(".badge", { hasText: "Disetujui" }).first()).toBeVisible();
});

test("peminjaman kembali rusak membuat laporan perbaikan dan Admin memulihkan asetnya", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(120_000);
  const assetCode = `PRJ-E2E-${Date.now().toString(36)}`.toUpperCase();

  // A dedicated asset, so the test never depends on what earlier runs left reserved.
  await login(page, adminEmail!, adminPassword!);
  const rooms = await (await page.request.get("/api/v1/reference-data?entity=rooms")).json();
  await mutate(page, "/api/v1/admin/equipment-assets", {
    equipment_type_id: projectorTypeId, home_room_id: rooms.data.items[0].id, asset_code: assetCode, name: "Proyektor E2E", condition: "GOOD",
  });
  await logout(page);

  const borrower = await registerReporter(page, "loan");
  await page.goto("/app/loans/new");
  const day = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Mulai digunakan").fill(`${day}T09:00`);
  await page.getByLabel("Batas pengembalian").fill(`${day}T15:00`);
  await page.getByLabel("Jumlah Proyektor Portabel").fill("1");
  await page.getByLabel("Tujuan peminjaman").fill("Presentasi tugas akhir dari pengujian E2E");
  await page.getByRole("button", { name: "Ajukan peminjaman" }).click();
  await page.waitForURL(/\/app\/loans\/[0-9a-f-]+\?created=1$/);
  const loanPath = new URL(page.url()).pathname;
  await logout(page);

  await login(page, adminEmail!, adminPassword!);
  await page.goto(loanPath);
  await page.getByRole("checkbox", { name: new RegExp(assetCode) }).check();
  await page.getByRole("button", { name: "Setujui dan alokasikan" }).click();
  await page.getByRole("dialog", { name: "Setujui dan alokasikan aset?" }).getByRole("button", { name: "Setujui" }).click();
  await expect(page.getByText("Peminjaman disetujui dan aset dialokasikan.")).toBeVisible();

  await page.getByRole("button", { name: "Serahkan alat", exact: true }).click();
  await page.getByRole("dialog", { name: "Serahkan alat sekarang?" }).getByRole("button", { name: "Serahkan" }).click();
  await expect(page.getByText("Alat tercatat telah diserahkan.")).toBeVisible();
  await logout(page);

  // The borrower reports they are done, with a photo of the equipment.
  await login(page, borrower.email, borrower.password);
  await page.goto(loanPath);
  const done = page.getByRole("form", { name: "Selesai meminjam" });
  const photo = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#5b6b7a" } }).jpeg().toBuffer();
  await done.getByLabel("Pilih foto").setInputFiles({ name: "proyektor.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(done.getByRole("img", { name: "Foto bukti alat 1" })).toBeVisible();
  await done.getByLabel("Kondisi alat dan catatan").fill("Lensa retak setelah dipakai presentasi, kabel lengkap.");
  await done.getByRole("button", { name: "Kirim laporan selesai" }).click();
  await page.getByRole("dialog", { name: "Kirim laporan selesai meminjam?" }).getByRole("button", { name: "Kirim laporan" }).click();
  await expect(page.getByText("Laporan selesai sudah terkirim.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: "Foto bukti pengembalian" }).getByRole("img")).toHaveCount(1);
  await logout(page);

  // The Admin sees the report in the list and on the loan, with the photo, then receives the items.
  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app/loans");
  await expect(page.locator("li", { hasText: "Presentasi tugas akhir dari pengujian E2E" }).first().getByText("Dilaporkan selesai")).toBeVisible();
  await page.goto(loanPath);
  await expect(page.getByText("Pemohon sudah melaporkan selesai meminjam.")).toBeVisible();
  await expect(page.getByText("Lensa retak setelah dipakai presentasi, kabel lengkap.")).toBeVisible();
  const evidence = page.getByRole("list", { name: "Foto bukti pengembalian" }).getByRole("img");
  const evidenceResponse = await page.request.get((await evidence.getAttribute("src"))!);
  expect(evidenceResponse.ok()).toBe(true);
  expect(evidenceResponse.headers()["content-type"]).toBe("image/jpeg");

  await page.getByLabel("Kondisi").selectOption("DAMAGED");
  await page.getByLabel("Catatan").fill("Lensa retak saat dikembalikan.");
  await page.getByRole("button", { name: "Selesaikan pengembalian" }).click();
  await page.getByRole("dialog", { name: "Catat pengembalian?" }).getByRole("button", { name: "Catat pengembalian" }).click();
  await expect(page.getByText("Pengembalian tercatat.")).toBeVisible();
  await expect(page.getByText("Kembali dengan temuan").first()).toBeVisible();

  await page.goto("/app/admin/services");
  const asset = page.locator("li", { hasText: assetCode });
  await expect(asset.locator(".badge", { hasText: "Perawatan" })).toBeVisible();
  await expect(asset.getByRole("link", { name: /^SIPEKA-/ })).toBeVisible();
  await asset.getByLabel("Kondisi setelah diperiksa").selectOption("GOOD");
  await asset.getByRole("button", { name: "Siap dipinjam" }).click();
  await page.getByRole("dialog", { name: `Kembalikan ${assetCode} ke daftar tersedia?` }).getByRole("button", { name: "Tandai tersedia" }).click();
  await expect(asset.locator(".badge", { hasText: "Tersedia" })).toBeVisible();
});
