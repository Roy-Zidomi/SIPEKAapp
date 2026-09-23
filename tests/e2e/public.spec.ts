import { expect, test } from "@playwright/test";

test("landing page exposes the product purpose and login path", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lapor fasilitas");
  await page.getByRole("link", { name: "Masuk", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Selamat datang" })).toBeVisible();
});

test("public registration is explicitly limited to reporters", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1, name: "Buat akun pelapor." })).toBeVisible();
  await expect(page.getByText("Registrasi publik selalu mendapat role Pelapor.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Daftar sebagai pelapor" })).toBeVisible();
  await expect(page.getByText("langsung masuk sebagai Pelapor")).toBeVisible();
});

test("password recovery is the only public OTP flow", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Lupa kata sandi?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole("heading", { level: 1, name: "Pulihkan akses akun." })).toBeVisible();
  await expect(page.getByText("OTP email hanya digunakan ketika Anda lupa kata sandi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim OTP pemulihan" })).toBeVisible();
});

test("landing theme toggle persists across reloads", async ({ page }) => {
  await page.goto("/");
  const landing = page.locator(".landing-page");
  await page.getByRole("button", { name: "Ganti tema terang atau gelap" }).click();
  const selectedTheme = await landing.getAttribute("data-theme");
  expect(selectedTheme).toMatch(/^(light|dark)$/);
  await page.reload();
  await expect(landing).toHaveAttribute("data-theme", selectedTheme!);
});

test("public pages do not overflow a mobile viewport", async ({ page }) => {
  for (const path of ["/", "/login", "/register", "/forgot-password"]) {
    await page.goto(path);
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll, `${path} overflowed horizontally`).toBeLessThanOrEqual(dimensions.width);
  }
});
