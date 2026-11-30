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

test("ukuran teks diperkecil dan diperbesar, lalu diingat setelah halaman dimuat ulang", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Kontrol ukuran teks ada di sidebar desktop; di ponsel ada di menu yang sama.");
  test.setTimeout(90_000);

  await registerReporter(page, "teks");
  await page.goto("/app");
  const sizes = page.getByRole("group", { name: "Ukuran teks" });
  const larger = sizes.getByRole("button", { name: "Perbesar teks" });
  const smaller = sizes.getByRole("button", { name: "Perkecil teks" });
  const rootSize = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);

  await expect(sizes).toContainText("100%");
  expect(await rootSize()).toBe("16px");
  await larger.click();
  await expect(sizes).toContainText("110%");
  await expect.poll(rootSize).toBe("17.6px");
  await larger.click();
  await expect(sizes).toContainText("125%");
  await expect.poll(rootSize).toBe("20px");
  await expect(larger).toBeDisabled();

  // The server renders the size, so the next page arrives at it.
  expect(await (await page.request.get("/app")).text()).toContain('data-text-size="xl"');
  await page.reload();
  await expect(sizes).toContainText("125%");
  expect(await rootSize()).toBe("20px");

  for (const label of ["110%", "100%", "90%"]) {
    await smaller.click();
    await expect(sizes).toContainText(label);
  }
  await expect.poll(rootSize).toBe("14.4px");
  await expect(smaller).toBeDisabled();
  await larger.click();
  await expect(sizes).toContainText("100%");
  await expect.poll(rootSize).toBe("16px");
});
