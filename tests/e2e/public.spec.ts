import { expect, test } from "@playwright/test";

test("landing page exposes the product purpose and login path", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lapor fasilitas");
  if (isMobile) {
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await page.getByRole("link", { name: "Masuk ke Akun", exact: true }).click();
  } else {
    await page.getByRole("link", { name: "Masuk", exact: true }).first().click();
  }
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Selamat datang" })).toBeVisible();
});

test("public registration is explicitly limited to reporters", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1, name: "Buat akun pelapor." })).toBeVisible();
  await expect(page.getByText("Registrasi publik selalu mendapat peran Pelapor.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Daftar sebagai pelapor" })).toBeVisible();
  await expect(page.getByText("langsung masuk sebagai Pelapor")).toBeVisible();
});

test("a forgotten password goes to the Administrator, with no email recovery", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Lupa kata sandi? Hubungi Administrator SIPEKA")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lupa kata sandi?" })).toHaveCount(0);
  expect((await page.goto("/forgot-password"))?.status()).toBe(404);
  const recovery = await page.request.post("/api/v1/auth/password/reset/request", { data: { email: "pelapor@example.test" } });
  expect(recovery.status()).toBe(404);
});

test("landing theme toggle persists across reloads", async ({ page, isMobile }) => {
  await page.goto("/");
  const landing = page.locator(".landing-page");
  if (isMobile) {
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
  }
  const toggle = page.getByRole("button", { name: "Ganti tema terang atau gelap" }).filter({ visible: true }).first();
  // On a cold dev server a click can land before hydration and be lost, so retry until the theme changes.
  await expect(async () => {
    await toggle.click();
    await expect(landing).toHaveAttribute("data-theme", /^(light|dark)$/, { timeout: 1_000 });
  }).toPass();
  const selectedTheme = await landing.getAttribute("data-theme");
  await page.reload();
  await expect(landing).toHaveAttribute("data-theme", selectedTheme!);
});

test("public pages do not overflow a mobile viewport", async ({ page }) => {
  for (const path of ["/", "/login", "/register"]) {
    await page.goto(path);
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll, `${path} overflowed horizontally`).toBeLessThanOrEqual(dimensions.width);
  }
});

test("mobile navigation opens drawer with full menu items on mobile viewports", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    const hamburger = page.getByRole("button", { name: "Buka menu navigasi" });
    await expect(hamburger).toBeVisible();
    await hamburger.click();
    const drawer = page.locator("#mobile-nav-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Tentang" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Alur Kerja" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Fitur" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "FAQ" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Peran" })).not.toBeVisible();
    await drawer.getByRole("button", { name: "Tutup menu" }).click();
    await expect(drawer).not.toBeVisible();
  } else {
    // Desktop: verify active state indicator
    const berandaLink = page.locator(".landing-nav-links a[href='#beranda']");
    await expect(berandaLink).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".landing-nav-links a[href='#peran']")).not.toBeVisible();
  }
});

test("workflow process grid and faq accordion work properly", async ({ page }) => {
  await page.goto("/");
  // Test workflow process cards are visible
  const stepCards = page.locator(".workflow-process-card");
  await expect(stepCards).toHaveCount(4);
  await expect(page.getByText("Pelaporan Kerusakan")).toBeVisible();
  await expect(page.getByText("Verifikasi & Penutupan")).toBeVisible();

  // Test FAQ accordion
  const faq2 = page.getByRole("button", { name: /fasilitas yang rusak sangat mendesak/ });
  await expect(faq2).toBeVisible();
  await faq2.click();
  await expect(page.getByText("Terindikasi mendesak")).toBeVisible();
});

test("mobile header hides top theme toggle and masuk button, keeping only brand and hamburger", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await expect(page.locator(".header-theme-toggle")).not.toBeVisible();
    await expect(page.locator(".header-nav-cta")).not.toBeVisible();
    await expect(page.getByRole("button", { name: "Buka menu navigasi" })).toBeVisible();
    await expect(page.locator("header .landing-brand")).toBeVisible();
  }
});


test("the eye button shows and hides the typed password", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("Kata sandi", { exact: true });
  await password.fill("Rahasia-123!");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Tampilkan kata sandi" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("Rahasia-123!");
  await page.getByRole("button", { name: "Sembunyikan kata sandi" }).click();
  await expect(password).toHaveAttribute("type", "password");
});
