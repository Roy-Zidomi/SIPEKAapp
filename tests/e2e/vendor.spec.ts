import { expect, test } from "@playwright/test";

import { activate, adminEmail, adminPassword, login, logout, mutate, registerReporter, staffAccount } from "./helpers";

// Vendor from supabase/seed.sql, with a contact person, phone and email.
const vendorId = "60000000-0000-4000-8000-000000000002";

test("pekerjaan vendor: kontak vendor tampil, dan dengan aturan aktif hasilnya diverifikasi Koordinator lain", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(150_000);

  // The Admin creates two coordinators and turns the rule on.
  await login(page, adminEmail!, adminPassword!);
  const buildings = await (await page.request.get("/api/v1/reference-data?entity=buildings")).json();
  const categories = await (await page.request.get("/api/v1/reference-data?entity=ticket-categories")).json();
  const building = buildings.data.items.find((item: { code: string }) => item.code === "TULT").id as string;
  const scope = { building, category: categories.data.items.find((item: { code: string }) => item.code === "ELEKTRIKAL").id as string };
  // No test technician covers building damage, so the internal list is empty for it.
  const buildingDamage = categories.data.items.find((item: { code: string }) => item.code === "BANGUNAN").id as string;
  const recorder = await staffAccount(page, "COORDINATOR", scope);
  const checker = await staffAccount(page, "COORDINATOR", scope);
  await page.goto("/app/admin/services#verifikasi");
  const rule = page.locator("#verifikasi");
  await rule.getByLabel(/Hasil pekerjaan vendor diverifikasi Koordinator lain/).check();
  await rule.getByLabel("Alasan perubahan").fill("Pekerjaan pihak ketiga diperiksa orang lain");
  await rule.getByRole("button", { name: "Simpan aturan" }).click();
  await expect(rule.getByRole("status")).toContainText("Aturan aktif");
  await logout(page);
  await activate(page, recorder);
  await logout(page);
  await activate(page, checker);
  await logout(page);

  try {
    // A reporter files a report.
    await registerReporter(page, "pelapor-vendor");
    const rooms = await (await page.request.get(`/api/v1/reference-data?entity=rooms&parent_id=${building}`)).json();
    const ticket = await mutate<{ id: string; version: number }>(page, "/api/v1/tickets", {
      room_id: rooms.data.items[0].id, facility_id: null, title: "Panel listrik lantai 2 berbunyi",
      description: "Panel listrik di lantai 2 berbunyi keras sejak pagi.", urgent_flag: false, related_ticket_id: null, attachment_ids: [],
    });
    await logout(page);

    // The first coordinator finds no internal technician for the work, so hands it to a vendor.
    await login(page, recorder.email, recorder.password);
    await mutate<{ version: number }>(page, `/api/v1/tickets/${ticket.id}/triage`, {
      action: "TRIAGE", category_id: buildingDamage, priority: "HIGH", expected_version: ticket.version,
    });
    await page.goto(`/app/tickets/${ticket.id}`);
    const assign = page.getByRole("form", { name: "Tetapkan pelaksana" });
    await expect(assign.getByText("Tidak ada teknisi internal untuk laporan ini.")).toBeVisible();
    await expect(assign.getByRole("button", { name: "Tetapkan pelaksana" })).toBeDisabled();
    await assign.getByRole("button", { name: "Tugaskan ke vendor" }).click();
    await assign.getByLabel("Vendor").selectOption(vendorId);
    await assign.getByRole("button", { name: "Tetapkan pelaksana" }).click();
    await expect(page.getByText("Pelaksana berhasil ditetapkan.")).toBeVisible();
    const assigned = (await (await page.request.get(`/api/v1/tickets/${ticket.id}`)).json()).data.ticket as { version: number };
    await expect(page.getByText("Kontak: Budi Demo")).toBeVisible();
    await expect(page.getByRole("link", { name: "0800-0000-0001" })).toHaveAttribute("href", "tel:080000000001");
    await expect(page.getByRole("link", { name: "Email" })).toHaveAttribute("href", /^mailto:layanan@daya-prima\.example\.test\?subject=/);
    // 0800 is toll-free, not a mobile number, so there is no WhatsApp link.
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveCount(0);

    // The same coordinator records the vendor's result, so may not verify it.
    const started = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticket.id}/transitions`, { action: "START", expected_version: assigned.version });
    await mutate(page, `/api/v1/tickets/${ticket.id}/resolutions`, {
      action_summary: "Vendor mengencangkan terminal panel", test_result: "Panel tidak berbunyi lagi", no_photo_reason: "Pengujian E2E",
      occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
    });
    await page.reload();
    await expect(page.getByText("Hasil ini Anda catat sendiri.")).toBeVisible();
    await expect(page.getByRole("form", { name: "Simpan verifikasi" })).toHaveCount(0);
    await logout(page);

    // Another coordinator verifies and closes it.
    await login(page, checker.email, checker.password);
    await page.goto(`/app/tickets/${ticket.id}`);
    const verification = page.getByRole("form", { name: "Simpan verifikasi" });
    await verification.getByLabel("Dasar pemeriksaan").fill("Panel diperiksa ulang bersama vendor.");
    await verification.getByRole("button", { name: "Simpan verifikasi" }).click();
    await page.getByRole("dialog", { name: "Terima hasil dan tutup laporan?" }).getByRole("button", { name: "Terima dan tutup" }).click();
    await expect(page.getByText("Keputusan verifikasi tersimpan.")).toBeVisible();
    await logout(page);
  } finally {
    // Back to the default, so other tests and demo data are unaffected.
    await login(page, adminEmail!, adminPassword!);
    await mutate(page, "/api/v1/admin/verification-rule", { separate_result_verifier: false, reason: "Kembali ke bawaan setelah E2E" }, "PUT");
    await logout(page);
  }
});
