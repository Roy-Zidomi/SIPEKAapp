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

  // Until a choice is made the app follows the device.
  await expect(themes.getByLabel("Sistem")).toBeChecked();
  expect(await scheme()).toBe("light dark");
  expect(await background()).toBe(lightBackground);

  await themes.getByText("Gelap", { exact: true }).click();
  await expect(themes.getByLabel("Gelap")).toBeChecked();
  await expect.poll(background).toBe(darkBackground);
  expect(await scheme()).toBe("dark");

  // The server renders the choice, so the next page arrives dark without a flash.
  expect(await (await page.request.get("/app")).text()).toContain('data-theme="dark"');
  await page.reload();
  await expect(themes.getByLabel("Gelap")).toBeChecked();
  expect(await background()).toBe(darkBackground);

  // "Sistem" follows the device; "Terang" stays light on a dark device.
  await themes.getByText("Sistem", { exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).toBe(darkBackground);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(background).toBe(lightBackground);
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
