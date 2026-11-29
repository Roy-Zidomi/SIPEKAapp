import { expect, test, type Page } from "@playwright/test";

import { registerReporter } from "./helpers";

function nonceOf(policy: string | undefined) {
  return /'nonce-([^']+)'/.exec(policy ?? "")?.[1];
}

/** Reports every blocked resource as a console error, which the test collects. */
async function watchViolations(page: Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|securitypolicyviolation/i.test(message.text())) violations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`securitypolicyviolation ${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  return violations;
}

test("setiap halaman memakai CSP dengan nonce baru, tanpa unsafe-inline untuk script, dan tanpa pelanggaran", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Kebijakan sama di semua perangkat; tombol tema landing ada di menu ponsel.");
  const violations = await watchViolations(page);

  const landing = await page.goto("/");
  const policy = landing!.headers()["content-security-policy"];
  expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(policy).toContain("worker-src 'self'");

  // Every script the server sent carries this request's nonce; the next request gets another one.
  const nonce = nonceOf(policy)!;
  const scripts = (await landing!.text()).match(/<script\b[^>]*>/g) ?? [];
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) expect(script).toContain(`nonce="${nonce}"`);
  const next = await page.request.get("/");
  expect(nonceOf(next.headers()["content-security-policy"])).not.toBe(nonce);

  // The scripts run: the landing page reacts to its theme toggle.
  const toggle = page.getByRole("button", { name: "Ganti tema terang atau gelap" }).filter({ visible: true }).first();
  await expect(async () => {
    await toggle.click();
    await expect(page.locator(".landing-page")).toHaveAttribute("data-theme", /^(light|dark)$/, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  // The service worker used by Web Push may still register.
  await page.goto("/login");
  const registration = await page.evaluate(() => navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(() => "ok", (error) => String(error)));
  expect(registration).toBe("ok");

  // Inside the app as well.
  await registerReporter(page, "csp");
  const app = await page.goto("/app/tickets/new");
  expect(app!.headers()["content-security-policy"]).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  await page.getByLabel("Gedung *").selectOption({ index: 1 });
  await expect(page.getByLabel("Ruangan / area *")).toBeEnabled();

  expect(violations).toEqual([]);
});
