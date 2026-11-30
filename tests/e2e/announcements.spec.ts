import { expect, test } from "@playwright/test";

import { activate, adminEmail, adminPassword, login, logout, mutate, registerReporter, staffAccount } from "./helpers";

// Gedung E and its common area from the seed; no other E2E test works there.
const roomE = "20000000-0000-4000-8000-000000000008";

test("koordinator mengumumkan gangguan, pelapor melihatnya sebelum melapor, lalu pengumuman diakhiri", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(150_000);

  const title = `Wi-Fi Gedung E gangguan ${Date.now().toString(36)}`;
  await login(page, adminEmail!, adminPassword!);
  const coordinator = await staffAccount(page, "COORDINATOR", { building: "", category: "" });
  await logout(page);

  // The first person hit files a report; the coordinator links it to the announcement.
  await registerReporter(page, "pelapor-e");
  const tracked = await mutate<{ id: string; ticket_number: string }>(page, "/api/v1/tickets", {
    room_id: roomE, facility_id: null, title: "Wi-Fi Gedung E tidak tersambung",
    description: "Perangkat tidak mendapat alamat jaringan di lantai dua Gedung E.", urgent_flag: false, attachment_ids: [],
  });
  await logout(page);
  await activate(page, coordinator);

  // The coordinator publishes a disruption for one building and one service, linked to that report.
  await page.goto("/app/announcements");
  const form = page.getByRole("form", { name: "Terbitkan pengumuman" });
  await form.getByLabel("Jenis").selectOption({ label: "Gangguan" });
  await form.getByLabel("Judul").fill(title);
  await form.getByLabel("Keterangan (opsional)").fill("Akses internet di Gedung E terputus sejak pagi. Gunakan jaringan seluler sementara.");
  await form.getByLabel("Gedung").selectOption({ label: "Gedung E" });
  await form.getByLabel("Layanan").selectOption({ label: "Teknologi Informasi" });
  await form.getByLabel("Nomor laporan terkait (opsional)").fill(tracked.ticket_number.toLowerCase());
  await form.getByRole("button", { name: "Terbitkan pengumuman" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pengumuman diterbitkan" })).toBeVisible();
  const published = page.getByRole("region", { name: "Sedang berlaku" }).getByRole("listitem").filter({ hasText: title });
  await expect(published).toContainText("Gedung E · Teknologi Informasi");
  await expect(published.getByRole("link", { name: tracked.ticket_number })).toHaveAttribute("href", `/app/tickets/${tracked.id}`);
  const announcementId = (await published.getAttribute("id"))!.replace("pengumuman-", "");
  await logout(page);

  // A reporter sees it on every page and next to the forms for Gedung E, not elsewhere.
  await registerReporter(page, "pengumuman");
  await page.goto("/app");
  // The bell counts the unseen announcement; opening it shows the announcement and clears that count.
  const bell = page.getByRole("button", { name: /^Notifikasi/ });
  await expect(bell).toHaveAccessibleName(/^Notifikasi, \d+ baru$/);
  await bell.click();
  await expect(page.getByRole("region", { name: "Pengumuman layanan" })).toContainText(title);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Pengumuman layanan" })).toHaveCount(0);
  await page.reload();
  await expect(bell).toHaveAccessibleName("Notifikasi");

  await page.goto("/app/tickets/new");
  const known = page.getByRole("region", { name: "Gangguan yang sudah diketahui" }).filter({ hasText: title });
  await expect(known).toHaveCount(0);
  await page.getByLabel("Gedung *").selectOption({ label: "E — Gedung E" });
  await expect(known).toBeVisible();
  await expect(known).toContainText("Gunakan jaringan seluler sementara.");
  await page.getByLabel("Gedung *").selectOption({ label: "TULT — TULT" });
  await expect(known).toHaveCount(0);

  await page.goto("/app/helpdesk/new");
  await page.getByLabel("Jenis layanan").selectOption({ label: "Teknologi Informasi — Learning Management System" });
  await expect(known).toHaveCount(0);
  await page.locator("#helpdesk-room").selectOption({ label: "Gedung E — Area Umum Gedung E (E-UMUM)" });
  await expect(known).toBeVisible();

  // Instead of filing another report, this reporter follows the linked one.
  await expect(known).toContainText(`Laporan terkait: ${tracked.ticket_number} · Dikirim`);
  await known.getByRole("button", { name: "Ikuti perkembangan" }).click();
  await expect(known).toContainText("Anda mengikuti laporan ini");
  await page.goto("/app");
  await expect(page.getByText(tracked.ticket_number).first()).toBeVisible();

  await page.goto(`/app/readiness/${roomE}`);
  await expect(known).toBeVisible();
  await expect(known).toContainText("Anda mengikuti laporan ini");
  await logout(page);

  // The coordinator ends it once service is back; it moves to the history with the note.
  await login(page, coordinator.email, coordinator.password);
  await page.goto("/app/announcements");
  await published.getByRole("button", { name: "Akhiri", exact: true }).click();
  const end = page.getByRole("form", { name: `Akhiri pengumuman ${title}` });
  await end.getByLabel("Catatan penutupan (opsional)").fill("Sudah pulih pukul 14.30");
  await end.getByRole("button", { name: "Akhiri sekarang" }).click();
  await expect(page.getByRole("status").filter({ hasText: "dipindahkan ke riwayat" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Riwayat 30 hari" }).getByRole("listitem").filter({ hasText: title }))
    .toContainText("Sudah pulih pukul 14.30");
  await page.goto("/app");
  await page.getByRole("button", { name: /^Notifikasi/ }).click();
  await expect(page.getByRole("region", { name: "Pusat notifikasi" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pengumuman layanan" }).filter({ hasText: title })).toHaveCount(0);
  await logout(page);

  // Both steps are in the Admin activity log.
  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app/admin/activity?category=announcements");
  for (const label of ["Pengumuman diterbitkan", "Pengumuman diakhiri"]) {
    await expect(page.locator("li", { hasText: label }).filter({ hasText: announcementId.slice(0, 8) }).first()).toBeVisible();
  }
});
