// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { landingThemeStorageKey, parseThemeChoice, saveThemeChoice, themeCookieName } from "@/lib/theme";

describe("pilihan tema", () => {
  afterEach(() => saveThemeChoice("system"));

  it("hanya mengenal terang dan gelap; selain itu mengikuti perangkat", () => {
    expect(parseThemeChoice("dark")).toBe("dark");
    expect(parseThemeChoice("light")).toBe("light");
    expect(parseThemeChoice("system")).toBe("system");
    expect(parseThemeChoice(undefined)).toBe("system");
    expect(parseThemeChoice("biru")).toBe("system");
  });

  it("menyimpan pilihan di cookie dan di kunci landing, lalu melupakannya saat kembali ke sistem", () => {
    saveThemeChoice("dark");
    expect(document.cookie).toContain(`${themeCookieName}=dark`);
    expect(window.localStorage.getItem(landingThemeStorageKey)).toBe("dark");
    saveThemeChoice("light");
    expect(document.cookie).toContain(`${themeCookieName}=light`);
    saveThemeChoice("system");
    expect(document.cookie).not.toContain(`${themeCookieName}=`);
    expect(window.localStorage.getItem(landingThemeStorageKey)).toBeNull();
  });
});

/** Splits "a, b(c, d)" at its top-level commas. */
function args(value: string) {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of value) {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) { parts.push(current.trim()); current = ""; } else current += character;
  }
  return [...parts, current.trim()];
}

function tokens(block: string) {
  return new Map([...block.matchAll(/(--[a-z-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

describe("token warna tema gelap", () => {
  const css = readFileSync(resolve("src/app/globals.css"), "utf8");
  const light = tokens(css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {"))));
  const supports = css.slice(css.indexOf("@supports (color: light-dark("));
  const dark = tokens(supports.slice(supports.indexOf(":root {"), supports.indexOf("}", supports.indexOf(":root {"))));

  it("setiap token warna punya nilai gelap, dengan nilai terang yang sama seperti tanpa tema", () => {
    const colours = [...light.keys()].filter((name) => !name.startsWith("--radius-"));
    expect(colours.length).toBeGreaterThan(30);
    for (const name of colours) {
      const value = dark.get(name);
      expect(value, name).toBeDefined();
      const call = /light-dark\((.*)\)/.exec(value!);
      expect(call, name).not.toBeNull();
      const [lightValue] = args(call![1]);
      expect(light.get(name), name).toContain(lightValue);
    }
  });

  it("tampilan cetak selalu terang", () => {
    expect(css).toMatch(/@media print \{\s*:root \{ color-scheme: light !important; \}/);
  });
});
