"use client";

import { MoonStars, Sun } from "@phosphor-icons/react";
import { useId, useSyncExternalStore } from "react";

import { useTheme } from "@/components/theme/theme-provider";

const darkQuery = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(darkQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const options = [
  { value: "light", label: "Terang", Icon: Sun },
  { value: "dark", label: "Gelap", Icon: MoonStars },
] as const;

/**
 * Light or dark, remembered on this device. Until someone picks one, the page
 * follows the device setting, and the switch shows whichever is in effect.
 */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const name = useId();
  const deviceDark = useSyncExternalStore(subscribe, () => window.matchMedia(darkQuery).matches, () => false);
  const shown = theme === "system" ? (deviceDark ? "dark" : "light") : theme;
  return <fieldset className="theme-switch">
    <legend className="sr-only">Tema tampilan</legend>
    {options.map(({ value, label, Icon }) => <label className="theme-option" key={value} title={`Tampilan ${label.toLowerCase()}`}>
      <input checked={shown === value} className="sr-only" name={name} type="radio" value={value} onChange={() => setTheme(value)} />
      <Icon aria-hidden="true" size={16} />
      <span className="theme-option-label">{label}</span>
    </label>)}
  </fieldset>;
}
