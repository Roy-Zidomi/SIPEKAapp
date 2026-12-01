import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { activate, adminEmail, adminPassword, login, logout, registerReporter, staffAccount } from "./helpers";

// Helpdesk categories from migration 006.
const lmsOption = "Teknologi Informasi — Learning Management System";
const deviceOption = "Teknologi Pembelajaran — Perangkat Pembelajaran";
// Unique per run, so the coordinator's queue holds one match even when earlier runs left requests behind.
const title = `Tidak dapat mengunggah tugas ke LMS ${Date.now().toString(36)}`;

test("permintaan helpdesk tanpa lokasi ditriage, dikerjakan petugas terpilih, lalu ditutup lewat antarmuka", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(150_000);

  // The Admin creates a coordinator and an LMS support officer (PRD CLS-F08).
  await login(page, adminEmail!, adminPassword!);
  const buildings = await (await page.request.get("/api/v1/reference-data?entity=buildings")).json();
  const categories = await (await page.request.get("/api/v1/reference-data?entity=ticket-categories")).json();
  const scope = {
    building: buildings.data.items.find((item: { code: string }) => item.code === "TULT").id as string,
    category: categories.data.items.find((item: { code: string }) => item.code === "LMS").id as string,
  };
  const coordinator = await staffAccount(page, "COORDINATOR", scope);
  const officer = await staffAccount(page, "TECHNICIAN", scope);
  const technicians = await (await page.request.get("/api/v1/admin/master-data/technicians")).json();
  const officerId = technicians.data.items.find((item: { user_id?: string }) => item.user_id === officer.id).id as string;
  await logout(page);
  await activate(page, coordinator);
  await logout(page);
  await activate(page, officer);
  await logout(page);

  // A device problem needs its location; an LMS problem can be sent without one (CLS-AC08).
  const reporter = await registerReporter(page, "helpdesk");
  await page.goto("/app/helpdesk/new");
  await page.getByLabel("Jenis layanan").selectOption({ label: deviceOption });
  await expect(page.locator("#helpdesk-room")).toHaveAttribute("required", "");
  await page.getByLabel("Jenis layanan").selectOption({ label: lmsOption });
  await expect(page.locator("#helpdesk-room")).not.toHaveAttribute("required");
  await page.getByLabel("Ringkasan kendala").fill(title);
  await page.getByLabel("Detail kendala").fill("Unggahan berhenti di 99 persen lalu muncul pesan galat waktu habis.");
  await page.getByRole("button", { name: "Kirim permintaan" }).click();
  await page.waitForURL(/\/app\/tickets\/[0-9a-f-]+\?created=1$/);
  const ticketPath = new URL(page.url()).pathname;
  await expect(page.getByText("Layanan jarak jauh")).toBeVisible();
  const listed = await (await page.request.get(`/api/v1/helpdesk?q=${encodeURIComponent(title)}`)).json();
  expect(listed.data.items).toEqual([expect.objectContaining({ id: ticketPath.split("/").pop(), title, status: "SUBMITTED", version: expect.any(Number) })]);
  expect(listed.data.items[0].service_domain_code).not.toBe("FACILITY");
  await logout(page);

  // The coordinator finds it in the helpdesk queue, triages it and picks the officer.
  await login(page, coordinator.email, coordinator.password);
  await page.goto("/app/helpdesk");
  await expect(page.getByText(title)).toBeVisible();
  await page.goto(ticketPath);
  const triage = page.getByRole("form", { name: "Triage laporan" });
  await triage.getByLabel("Kategori").selectOption({ label: "Learning Management System" });
  await triage.getByLabel("Prioritas").selectOption("MEDIUM");
  await triage.getByRole("button", { name: "Triage laporan" }).click();
  await expect(page.getByText("Laporan berhasil ditriage.")).toBeVisible();
  const assign = page.getByRole("form", { name: "Tetapkan pelaksana" });
  await assign.getByLabel("Teknisi").selectOption(officerId);
  await assign.getByRole("button", { name: "Tetapkan pelaksana" }).click();
  await expect(page.getByText("Pelaksana berhasil ditetapkan.")).toBeVisible();
  await logout(page);

  // Only the chosen officer is notified, starts the work and submits the result (CLS-AC09).
  await login(page, officer.email, officer.password);
  await page.goto("/app/notifications");
  await expect(page.getByText(`Anda ditugaskan menangani: ${title}`)).toBeVisible();
  await page.goto(ticketPath);
  await page.getByRole("button", { name: "Mulai pekerjaan" }).click();
  await expect(page.getByText("Status berhasil diperbarui.")).toBeVisible();
  const result = page.getByRole("form", { name: "Ajukan hasil" });
  await result.getByLabel("Tindakan yang dilakukan").fill("Batas ukuran unggahan LMS dinaikkan untuk kelas ini.");
  await result.getByLabel("Hasil uji fungsi").fill("Berkas 80 MB berhasil diunggah dari akun uji.");
  // Without a photo a reason is required; a camera-sized photo over 2 MB is shrunk in the browser.
  await expect(result.getByLabel("Alasan tanpa foto hasil")).toBeVisible();
  const pixels = Buffer.alloc(1400 * 1400 * 3);
  for (let index = 0; index < pixels.length; index += 1) pixels[index] = Math.floor(index / 3 / 1400 + (index % 4200) / 21) % 256;
  const photo = await sharp(pixels, { raw: { width: 1400, height: 1400, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
  expect(photo.length).toBeGreaterThan(2_000_000);
  await result.getByLabel("Pilih foto").setInputFiles({ name: "hasil-lms.png", mimeType: "image/png", buffer: photo });
  await expect(result.getByRole("img", { name: "Foto bukti hasil 1" })).toBeVisible();
  await expect(result.getByLabel("Alasan tanpa foto hasil")).toHaveCount(0);
  await result.getByRole("button", { name: "Hapus foto bukti hasil 1" }).click();
  await expect(result.getByLabel("Alasan tanpa foto hasil")).toBeVisible();
  await result.getByLabel("Pilih foto").setInputFiles({ name: "hasil-lms.png", mimeType: "image/png", buffer: photo });
  await expect(result.getByRole("img", { name: "Foto bukti hasil 1" })).toBeVisible();
  await result.getByRole("button", { name: "Ajukan hasil" }).click();
  await page.getByRole("dialog", { name: "Ajukan hasil untuk verifikasi?" }).getByRole("button", { name: "Ajukan hasil" }).click();
  // The photo is shrunk and uploaded before the result is saved, so this can take a while.
  await expect(page.getByText("Hasil diajukan untuk verifikasi.")).toBeVisible({ timeout: 30_000 });
  await logout(page);

  // The coordinator accepts the result, which closes the request.
  await login(page, coordinator.email, coordinator.password);
  await page.goto(ticketPath);
  // The coordinator checks the evidence photo inside the submitted result, which opens first.
  await expect(page.getByRole("tab", { name: /^Hasil & verifikasi/ })).toHaveAttribute("aria-selected", "true");
  const evidence = page.getByRole("list", { name: "Foto bukti hasil" }).getByRole("img");
  await expect(evidence).toHaveCount(1);
  const photoResponse = await page.request.get((await evidence.getAttribute("src"))!);
  expect(photoResponse.ok()).toBe(true);
  expect(photoResponse.headers()["content-type"]).toBe("image/jpeg");
  const verification = page.getByRole("form", { name: "Simpan verifikasi" });
  await verification.getByLabel("Dasar pemeriksaan").fill("Pelapor dapat mengunggah tugas setelah perubahan.");
  await verification.getByRole("button", { name: "Simpan verifikasi" }).click();
  await page.getByRole("dialog", { name: "Terima hasil dan tutup laporan?" }).getByRole("button", { name: "Terima dan tutup" }).click();
  await expect(page.getByText("Keputusan verifikasi tersimpan.")).toBeVisible();
  await logout(page);

  // The requester sees the request closed.
  await login(page, reporter.email, reporter.password);
  await page.goto(ticketPath);
  await expect(page.locator(".badge", { hasText: "Ditutup" }).first()).toBeVisible();

  // The longer parts are tabs; the chosen tab is kept in the address, so a reload keeps it.
  const history = page.getByRole("tabpanel", { name: "Riwayat status" });
  await expect(page.getByRole("tab", { name: "Riwayat status" })).toHaveAttribute("aria-selected", "true");
  await expect(history.locator(".badge", { hasText: "Ditutup" })).toBeVisible();
  await page.getByRole("tab", { name: /^Percakapan/ }).click();
  await expect(history).toBeHidden();
  await expect(page.getByRole("tabpanel", { name: /^Percakapan/ }).getByText("Laporan sudah berakhir sehingga tidak menerima komentar baru.")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /^Foto/ })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: /^Foto/ }).getByRole("img", { name: "Foto hasil 1" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: /^Foto/ })).toHaveAttribute("aria-selected", "true");
});
