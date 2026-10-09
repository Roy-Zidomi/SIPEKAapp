import { expect, test, type Page } from "@playwright/test";

import { adminEmail, adminPassword, login, logout, mutate, registerReporter } from "./helpers";

const electricalCategoryCode = "ELEKTRIKAL";

async function chooseTultRoom(page: Page) {
  const tult = await page.locator("#building_id option", { hasText: "TULT" }).first().getAttribute("value");
  await page.locator("#building_id").selectOption(tult!);
  await expect.poll(() => page.locator("#room_id option").count()).toBeGreaterThan(1);
  await page.locator("#room_id").selectOption({ index: 1 });
}

async function staffAccount(page: Page, role: "COORDINATOR" | "TECHNICIAN", scope: { building: string; category: string }) {
  const run = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const email = `${role.toLowerCase()}.${run}@example.test`;
  const created = await mutate<{ user: { id: string }; temporary_password: string }>(page, "/api/v1/admin/users", {
    display_name: `${role} Tahap 4`, email, role,
    building_ids: role === "TECHNICIAN" ? [scope.building] : [],
    ticket_category_ids: role === "TECHNICIAN" ? [scope.category] : [],
  });
  return { email, password: created.temporary_password, id: created.user.id };
}

async function activate(page: Page, account: { email: string; password: string }) {
  await login(page, account.email, account.password);
  const password = `Tahap4-${Date.now()}-aA1!`;
  await mutate(page, "/api/v1/auth/password", { password, confirmation: password });
  account.password = password;
}

test("laporan diikuti pelapor lain, ditutup, dinilai, lalu dilanjutkan", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(150_000);

  // Staff accounts first, as the Admin.
  await login(page, adminEmail!, adminPassword!);
  const buildings = await (await page.request.get("/api/v1/reference-data?entity=buildings")).json();
  const categories = await (await page.request.get("/api/v1/reference-data?entity=ticket-categories")).json();
  const scope = {
    building: buildings.data.items.find((item: { code: string }) => item.code === "TULT").id as string,
    category: categories.data.items.find((item: { code: string }) => item.code === electricalCategoryCode).id as string,
  };
  const coordinator = await staffAccount(page, "COORDINATOR", scope);
  const technician = await staffAccount(page, "TECHNICIAN", scope);
  const technicians = await (await page.request.get("/api/v1/admin/master-data/technicians")).json();
  const technicianMasterId = technicians.data.items.find((item: { user_id?: string }) => item.user_id === technician.id).id as string;
  await logout(page);
  await activate(page, coordinator);
  await logout(page);
  await activate(page, technician);
  await logout(page);

  // Reporter A files a report and sees its progress.
  const reporterA = await registerReporter(page, "pelapor-a");
  await page.goto("/app/tickets/new");
  await chooseTultRoom(page);
  await page.locator("#title").fill("Proyektor kelas berkedip terus");
  await page.locator("#description").fill("Proyektor berkedip setiap beberapa detik sehingga materi tidak terbaca.");
  await page.getByRole("button", { name: "Kirim laporan" }).click();
  await page.waitForURL(/\/app\/tickets\/[0-9a-f-]+\?created=1$/);
  const ticketPath = new URL(page.url()).pathname;
  const ticketId = ticketPath.split("/").at(-1)!;
  const ticketNumber = (await page.locator("p.font-mono").first().innerText()).trim();
  expect(ticketNumber).toMatch(/^SIPEKA-\d{4}-\d{6}$/);
  await expect(page.getByRole("heading", { name: "Progres penanganan" })).toBeVisible();
  await expect(page.locator(".ticket-steps [aria-current=step]")).toContainText("Ditriage");
  await logout(page);

  // Reporter B has the same problem and follows instead of filing a duplicate.
  await registerReporter(page, "pelapor-b");
  await page.goto("/app/tickets/new");
  await chooseTultRoom(page);
  const existing = page.locator("li", { hasText: ticketNumber });
  await expect(existing).toBeVisible();
  await existing.getByRole("button", { name: "Saya juga mengalami" }).click();
  await expect(page.getByRole("status")).toContainText(`Anda mengikuti ${ticketNumber}`);
  await page.goto(ticketPath);
  await expect(page.getByText("Anda mengikuti laporan ini")).toBeVisible();
  await expect(page.getByText("2 orang terdampak")).toBeVisible();
  await expect(page.getByText("Proyektor berkedip setiap beberapa detik")).toHaveCount(0);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Laporan yang Anda ikuti" })).toBeVisible();
  await logout(page);

  // The coordinator sees two affected people, triages and assigns; the technician resolves; the coordinator closes.
  await login(page, coordinator.email, coordinator.password);
  await page.goto(ticketPath);
  await expect(page.getByText("2 orang (1 mengikuti laporan ini)")).toBeVisible();
  const detail = await (await page.request.get(`/api/v1/tickets/${ticketId}`)).json();
  const triaged = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticketId}/triage`, {
    action: "TRIAGE", category_id: scope.category, priority: "HIGH", expected_version: detail.data.ticket.version,
  });
  const assigned = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticketId}/assignments`, {
    handler_type: "INTERNAL", internal_technician_id: technicianMasterId, expected_version: triaged.version,
  });
  await logout(page);
  await login(page, technician.email, technician.password);
  const started = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticketId}/transitions`, { action: "START", expected_version: assigned.version });
  const resolution = await mutate<{ id: string; version: number }>(page, `/api/v1/tickets/${ticketId}/resolutions`, {
    action_summary: "Kabel HDMI diganti", test_result: "Tampilan stabil", no_photo_reason: "Pengujian E2E",
    occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
  });
  await logout(page);
  await login(page, coordinator.email, coordinator.password);
  await mutate(page, `/api/v1/resolutions/${resolution.id}/verifications`, {
    decision: "ACCEPTED", notes: "Proyektor diuji normal.", verified_at: new Date().toISOString(), expected_version: resolution.version,
  });
  await logout(page);

  // Reporter A rates the closed report and starts a follow-up.
  await login(page, reporterA.email, reporterA.password);
  await page.goto(ticketPath);
  await expect(page.locator(".ticket-steps .is-done")).toHaveCount(6);
  await page.getByLabel("2 – Tidak puas").check({ force: true });
  await page.getByLabel(/^Komentar/).fill("Butuh waktu terlalu lama.");
  await page.getByRole("button", { name: "Kirim penilaian" }).click();
  await expect(page.getByRole("heading", { name: "Penilaian pelapor" })).toBeVisible();
  await expect(page.getByText("2 dari 5")).toBeVisible();
  await page.getByRole("link", { name: "Buat laporan lanjutan" }).click();
  await page.waitForURL(/\/app\/tickets\/new\?related=/);
  await expect(page.getByText(`Laporan lanjutan dari ${ticketNumber}`)).toBeVisible();
  await expect(page.locator("#title")).toHaveValue("Lanjutan: Proyektor kelas berkedip terus");
  await expect(page.locator("#room_id")).not.toHaveValue("");
  await logout(page);

  // The coordinator is told about the low rating, finds the ticket by number and opens the room history.
  await login(page, coordinator.email, coordinator.password);
  await page.goto("/app/notifications");
  await expect(page.getByText(`Pelapor kurang puas dengan ${ticketNumber}`)).toBeVisible();
  await page.goto("/app");
  await page.locator("#quick-search").fill(ticketNumber);
  await page.locator("#quick-search").press("Enter");
  await page.waitForURL(new RegExp(`${ticketPath}$`));
  await page.getByRole("link", { name: "Riwayat ruangan" }).click();
  await page.waitForURL(/\/app\/rooms\/[0-9a-f-]+$/);
  await expect(page.getByText("Riwayat ruangan", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(ticketNumber) })).toBeVisible();
});
