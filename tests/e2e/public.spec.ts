import { expect, test } from "@playwright/test";

test("landing page exposes the product purpose and login path", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pelaporan fasilitas");
  await page.getByRole("link", { name: "Masuk ke aplikasi" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Selamat datang" })).toBeVisible();
});

test("public pages do not overflow a mobile viewport", async ({ page }) => {
  await page.goto("/");
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
});
