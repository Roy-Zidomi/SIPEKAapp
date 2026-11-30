import { expect, test } from "@playwright/test";

import { logout, registerReporter } from "./helpers";

const lightBackground = "rgb(245, 247, 250)";
const darkBackground = "rgb(15, 23, 21)";

test("tema gelap dipilih di aplikasi, langsung dirender server, dan ikut ke landing serta halaman masuk", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Pemilih tema ada di sidebar desktop; di ponsel ada di menu yang sama.");
  test.setTimeout(90_000);

  await page.emulateMedia({ colorScheme: "light" });
  await registerReporter(page, "tema");
  await page.goto("/app");
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  const themes = page.getByRole("group", { name: "Tema tampilan" });

  // Only light and dark are offered. Until one is picked the app follows the device,
  // and the switch marks whichever theme is in effect.
  await expect(themes.getByRole("radio")).toHaveCount(2);
  await expect(themes.getByLabel("Terang")).toBeChecked();
  expect(await scheme()).toBe("light dark");
  expect(await background()).toBe(lightBackground);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).toBe(darkBackground);
  await expect(themes.getByLabel("Gelap")).toBeChecked();
  await page.emulateMedia({ colorScheme: "light" });

  await themes.getByText("Gelap", { exact: true }).click();
  await expect(themes.getByLabel("Gelap")).toBeChecked();
  await expect.poll(background).toBe(darkBackground);
  expect(await scheme()).toBe("dark");

  // The server renders the choice, so the next page arrives dark without a flash.
  expect(await (await page.request.get("/app")).text()).toContain('data-theme="dark"');
  await page.reload();
  await expect(themes.getByLabel("Gelap")).toBeChecked();
  expect(await background()).toBe(darkBackground);

  // A picked theme stays when the device setting changes.
  await themes.getByText("Terang", { exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).toBe(lightBackground);

  // The public landing page and the sign-in page follow the same choice.
  await page.emulateMedia({ colorScheme: "light" });
  await themes.getByText("Gelap", { exact: true }).click();
  await expect.poll(background).toBe(darkBackground);
  await page.goto("/");
  await expect(page.locator(".landing-page")).toHaveAttribute("data-theme", "dark");
  await logout(page);
  expect(await (await page.request.get("/login")).text()).toContain('data-theme="dark"');
  await page.goto("/login");
  expect(await background()).toBe(darkBackground);
});

test("sidebar diciutkan menjadi ikon saja, dilebarkan lagi, dan diingat setelah dimuat ulang", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Di ponsel menu ada di laci navigasi, bukan sidebar.");
  test.setTimeout(90_000);

  await registerReporter(page, "sidebar");
  await page.goto("/app");
  const sidebar = page.locator(".app-sidebar");
  const width = () => sidebar.evaluate((element) => Math.round(element.getBoundingClientRect().width));
  const label = sidebar.locator(".nav-label", { hasText: "Ringkasan" });

  expect(await width()).toBeGreaterThan(200);
  await expect(label).toBeVisible();
  await sidebar.getByRole("button", { name: "Ciutkan sidebar" }).click();
  await expect.poll(width).toBeLessThan(90);
  // The label leaves the screen but not the accessibility tree, and the icon keeps a tooltip.
  await expect(sidebar.getByRole("link", { name: "Ringkasan", exact: true })).toHaveAttribute("title", "Ringkasan");
  expect(await label.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(1);

  // The server renders the choice, so the next page arrives collapsed.
  expect(await (await page.request.get("/app")).text()).toContain('data-sidebar="collapsed"');
  await page.reload();
  expect(await width()).toBeLessThan(90);
  await sidebar.getByRole("button", { name: "Lebarkan sidebar" }).click();
  await expect.poll(width).toBeGreaterThan(200);
  await expect(label).toBeVisible();
});
