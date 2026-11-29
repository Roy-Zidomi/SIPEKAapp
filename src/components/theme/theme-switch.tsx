"use client";

import { Desktop, MoonStars, Sun } from "@phosphor-icons/react";
import { useId } from "react";

import { useTheme } from "@/components/theme/theme-provider";
import type { ThemeChoice } from "@/lib/theme";

const options: Array<{ value: ThemeChoice; label: string; hint: string; Icon: typeof Sun }> = [
  { value: "light", label: "Terang", hint: "Selalu tampilan terang", Icon: Sun },
  { value: "dark", label: "Gelap", hint: "Selalu tampilan gelap", Icon: MoonStars },
  { value: "system", label: "Sistem", hint: "Ikuti pengaturan perangkat", Icon: Desktop },
];

/** Light, dark or the device's setting; remembered on this device. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const name = useId();
  return <fieldset className="theme-switch">
    <legend className="sr-only">Tema tampilan</legend>
    {options.map(({ value, label, hint, Icon }) => <label className="theme-option" key={value} title={hint}>
      <input checked={theme === value} className="sr-only" name={name} type="radio" value={value} onChange={() => setTheme(value)} />
      <Icon aria-hidden="true" size={16} weight="bold" />
      <span>{label}</span>
    </label>)}
  </fieldset>;
}
