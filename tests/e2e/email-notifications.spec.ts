import { expect, test } from "@playwright/test";

import { activate, adminEmail, adminPassword, login, logout, mutate, origin, registerReporter, staffAccount } from "./helpers";

// Mailpit is the SMTP inbox of the local Supabase stack. The test runs when the
// app sends through its SMTP port (SMTP_HOST, SMTP_PORT, SMTP_FROM) and
// E2E_MAILPIT_URL points at its web API.
const mailpit = process.env.E2E_MAILPIT_URL;

type MailSummary = { ID: string; Subject: string };

async function findEmail(to: string, subject: string): Promise<MailSummary | null> {
  const response = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  if (!response.ok) return null;
  const body = await response.json() as { messages?: MailSummary[] };
  return body.messages?.find((message) => message.Subject === subject) ?? null;
}

test("koordinator yang mengaktifkan notifikasi email menerima laporan baru lewat SMTP, lalu dapat berhenti", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Kredensial admin E2E tidak tersedia.");
  test.skip(!mailpit, "Inbox SMTP lokal (E2E_MAILPIT_URL) tidak tersedia.");
  test.skip(testInfo.project.name.includes("mobile"), "Workflow mutasi dijalankan satu kali pada project desktop.");
  test.setTimeout(120_000);

  await login(page, adminEmail!, adminPassword!);
  const coordinator = await staffAccount(page, "COORDINATOR", { building: "", category: "" });
  await logout(page);
  await activate(page, coordinator);

  // Email is off until the person turns it on, and the page says where it will go.
  await page.goto("/app/notifications");
  const panel = page.getByRole("region", { name: "Notifikasi email" });
  await expect(panel).toContainText(coordinator.email);
  await panel.getByRole("button", { name: "Aktifkan email" }).click();
  await expect(panel.getByRole("status")).toHaveText("Notifikasi email diaktifkan.");
  await expect(panel.getByRole("button", { name: "Nonaktifkan email" })).toBeVisible();
  await logout(page);

  // A new report notifies every active coordinator; this one also gets an email.
  await registerReporter(page, "email");
  const buildings = await (await page.request.get("/api/v1/reference-data?entity=buildings")).json();
  const tult = buildings.data.items.find((item: { code: string }) => item.code === "TULT");
  const rooms = await (await page.request.get(`/api/v1/reference-data?entity=rooms&parent_id=${tult.id}`)).json();
  const title = `Stopkontak meja dosen longgar ${Date.now().toString(36)}`;
  const ticket = await mutate<{ id: string; ticket_number: string }>(page, "/api/v1/tickets", {
    room_id: rooms.data.items[0].id,
    facility_id: null,
    title,
    description: "Colokan mudah lepas saat dipakai untuk proyektor pada pengujian E2E.",
    urgent_flag: false,
    attachment_ids: [],
  });
  await logout(page);

  const subject = `[SIPEKA] Laporan baru ${ticket.ticket_number}`;
  await expect.poll(() => findEmail(coordinator.email, subject), { timeout: 30_000 }).not.toBeNull();
  const summary = (await findEmail(coordinator.email, subject))!;
  const message = await (await fetch(`${mailpit}/api/v1/message/${summary.ID}`)).json() as { Text: string; HTML: string };
  expect(message.Text).toContain(`${origin}/app/tickets/${ticket.id}`);
  expect(message.HTML).toContain(`href="${origin}/app/tickets/${ticket.id}"`);
  // The report title is the notification body, which stays behind sign-in.
  expect(`${message.Text}${message.HTML}`).not.toContain(title);
  const headers = await (await fetch(`${mailpit}/api/v1/message/${summary.ID}/headers`)).json() as Record<string, string[]>;
  expect(headers["List-Unsubscribe"]).toEqual([`<${origin}/app/notifications>`]);

  // The coordinator stops it again from the same page.
  await login(page, coordinator.email, coordinator.password);
  await page.goto("/app/notifications");
  await panel.getByRole("button", { name: "Nonaktifkan email" }).click();
  await expect(panel.getByRole("status")).toHaveText("Notifikasi email dinonaktifkan.");
  await expect(panel.getByRole("button", { name: "Aktifkan email" })).toBeVisible();
});
