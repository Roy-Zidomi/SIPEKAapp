import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const adminEmail = process.env.E2E_ADMIN_EMAIL;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
const testNetwork = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

async function login(page: Page, email: string, password: string) {
  const response = await page.request.post("/api/v1/auth/login", {
    data: { email, password },
    headers: { origin: "http://127.0.0.1:3000", "x-forwarded-for": testNetwork },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

async function mutate<T>(page: Page, path: string, body: unknown, method = "POST"): Promise<T> {
  const csrfResponse = await page.request.get("/api/v1/auth/csrf");
  const csrfBody = await csrfResponse.json();
  const response = await page.request.fetch(path, {
    method,
    data: body,
    headers: {
      "x-csrf-token": csrfBody.data.csrf_token,
      "idempotency-key": crypto.randomUUID(),
      origin: "http://127.0.0.1:3000",
    },
  });
  const payload = response.status() === 204 ? undefined : await response.json();
  expect(response.ok(), JSON.stringify(payload)).toBe(true);
  return payload?.data as T;
}

async function logout(page: Page) {
  await mutate(page, "/api/v1/auth/logout", {});
}

test("halaman profil tersedia dan responsif untuk akun terautentikasi", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Profil dan keamanan" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Foto profil" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Ganti kata sandi" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
});

test("navigasi mobile membuka menu, menandai halaman aktif, dan menyediakan tombol keluar", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(!testInfo.project.name.includes("mobile"), "Menu drawer hanya tampil pada viewport mobile.");
  await login(page, adminEmail!, adminPassword!);
  await page.goto("/app");
  const menu = page.getByRole("dialog", { name: "Menu navigasi" });
  await expect(menu).toBeHidden();

  await page.getByRole("button", { name: "Buka menu navigasi" }).click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link", { name: "Ringkasan" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("button", { name: "Keluar" })).toBeVisible();

  await menu.getByRole("link", { name: "Peminjaman" }).click();
  await expect(page).toHaveURL(/\/app\/loans$/);
  await expect(menu).toBeHidden();

  await page.getByRole("button", { name: "Buka menu navigasi" }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("alur terautentikasi laporan sampai CLOSED", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  // Around twenty requests and four logins; on a cold `next dev` each route compiles on first use.
  test.setTimeout(90_000);
  await page.goto("/");
  await login(page, adminEmail!, adminPassword!);
  const run = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const initialUsers: Record<string, { email: string; password: string; id: string }> = {};
  const buildingsResponse = await page.request.get("/api/v1/reference-data?entity=buildings");
  const buildingsBody = await buildingsResponse.json();
  const tult = buildingsBody.data.items.find((item: { code: string }) => item.code === "TULT") as { id: string };
  const categoriesResponse = await page.request.get("/api/v1/reference-data?entity=ticket-categories");
  const categories = await categoriesResponse.json();
  const electrical = categories.data.items.find((item: { code: string }) => item.code === "ELEKTRIKAL") as { id: string };
  expect(tult).toBeTruthy();
  expect(electrical).toBeTruthy();
  for (const role of ["REPORTER", "COORDINATOR", "TECHNICIAN"] as const) {
    const email = `${role.toLowerCase()}.${run}@example.test`;
    const created = await mutate<{ user: { id: string }; temporary_password: string }>(page, "/api/v1/admin/users", {
      display_name: `${role} E2E`, email, role,
      building_ids: role === "TECHNICIAN" ? [tult.id] : [],
      ticket_category_ids: role === "TECHNICIAN" ? [electrical.id] : [],
    });
    initialUsers[role] = { email, password: created.temporary_password, id: created.user.id };
  }
  const techniciansResponse = await page.request.get("/api/v1/admin/master-data/technicians");
  const techniciansBody = await techniciansResponse.json();
  expect(techniciansResponse.ok(), JSON.stringify(techniciansBody)).toBe(true);
  const technicianMaster = techniciansBody.data.items.find(
    (item: { user_id?: string }) => item.user_id === initialUsers.TECHNICIAN.id,
  ) as { id: string } | undefined;
  expect(technicianMaster).toBeTruthy();
  await logout(page);

  const changedPasswords: Record<string, string> = {};
  for (const role of ["REPORTER", "COORDINATOR", "TECHNICIAN"] as const) {
    await login(page, initialUsers[role].email, initialUsers[role].password);
    const password = `E2E-${role}-${run}-aA1!`;
    await mutate(page, "/api/v1/auth/password", { password, confirmation: password });
    changedPasswords[role] = password;
    await logout(page);
  }

  await login(page, initialUsers.REPORTER.email, changedPasswords.REPORTER);
  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Profil dan keamanan" })).toBeVisible();

  await page.getByLabel("Nama lengkap").fill("Pelapor Profil E2E");
  await page.getByRole("button", { name: "Simpan nama" }).click();
  await expect(page.getByText("Nama berhasil diperbarui.")).toBeVisible();

  const avatar = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "#0f766e" },
  }).png().toBuffer();
  await page.locator('input[type="file"]').setInputFiles({ name: "avatar-e2e.png", mimeType: "image/png", buffer: avatar });
  await page.getByRole("button", { name: "Simpan foto" }).click();
  await expect(page.getByText("Foto profil berhasil diperbarui.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Foto profil" }).getByRole("img", { name: "Foto profil Pelapor Profil E2E" })).toBeVisible();
  await page.getByRole("button", { name: "Hapus foto" }).click();
  await page.getByRole("dialog", { name: "Hapus foto profil?" }).getByRole("button", { name: "Hapus foto" }).click();
  await expect(page.getByText("Foto profil berhasil dihapus.")).toBeVisible();

  const profilePassword = `Profile-${run}-aA1!`;
  await page.getByLabel("Kata sandi baru", { exact: true }).fill(profilePassword);
  await page.getByLabel("Konfirmasi kata sandi baru").fill(profilePassword);
  await page.getByRole("button", { name: "Perbarui kata sandi" }).click();
  await expect(page.getByText("Kata sandi berhasil diperbarui.")).toBeVisible();

  const roomResponse = await page.request.get(`/api/v1/reference-data?entity=rooms&parent_id=${tult.id}`);
  const rooms = await roomResponse.json();
  const ticket = await mutate<{ id: string; version: number }>(page, "/api/v1/tickets", {
    room_id: rooms.data.items[0].id,
    facility_id: null,
    title: "Lampu ruang uji tidak menyala",
    description: "Lampu tidak menyala ketika sakelar diaktifkan pada pengujian E2E.",
    urgent_flag: false,
    attachment_ids: [],
  });
  await logout(page);

  await login(page, initialUsers.COORDINATOR.email, changedPasswords.COORDINATOR);
  const triaged = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticket.id}/triage`, {
    action: "TRIAGE", category_id: electrical.id, priority: "MEDIUM", expected_version: ticket.version,
  });
  const assigned = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticket.id}/assignments`, {
    handler_type: "INTERNAL", internal_technician_id: technicianMaster!.id, expected_version: triaged.version,
  });
  await logout(page);

  await login(page, initialUsers.TECHNICIAN.email, changedPasswords.TECHNICIAN);
  await page.goto("/app/notifications");
  await expect(page.getByRole("heading", { level: 1, name: "Notifikasi Anda" })).toBeVisible();
  await expect(page.getByText(/Penugasan baru FF-/)).toBeVisible();
  await expect(page.getByText("Anda ditugaskan menangani: Lampu ruang uji tidak menyala")).toBeVisible();
  const started = await mutate<{ version: number }>(page, `/api/v1/tickets/${ticket.id}/transitions`, {
    action: "START", expected_version: assigned.version,
  });
  await mutate(page, `/api/v1/tickets/${ticket.id}/work-logs`, {
    event_type: "ACTION", visibility: "PUBLIC", description: "Mengganti lampu uji.", occurred_at: new Date().toISOString(), attachment_ids: [],
  });
  const resolution = await mutate<{ id: string; version: number }>(page, `/api/v1/tickets/${ticket.id}/resolutions`, {
    action_summary: "Lampu diganti", test_result: "Lampu menyala stabil", no_photo_reason: "Skenario E2E tanpa foto",
    occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
  });
  await logout(page);

  await login(page, initialUsers.COORDINATOR.email, changedPasswords.COORDINATOR);
  const closed = await mutate<{ ticket_status: string }>(page, `/api/v1/resolutions/${resolution.id}/verifications`, {
    decision: "ACCEPTED", notes: "Hasil uji diterima pada skenario E2E.", verified_at: new Date().toISOString(), expected_version: resolution.version,
  });
  expect(closed.ticket_status).toBe("CLOSED");
  const detailResponse = await page.request.get(`/api/v1/tickets/${ticket.id}`);
  const detail = await detailResponse.json();
  expect(detail.data.ticket.status).toBe("CLOSED");
});
