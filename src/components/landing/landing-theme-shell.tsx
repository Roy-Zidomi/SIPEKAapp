"use client";

import { Buildings, MoonStars, Sun } from "@phosphor-icons/react";
import Link from "next/link";
import { useSyncExternalStore } from "react";

type Theme = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "fixflow-landing-theme";
const THEME_EVENT = "fixflow-theme-change";

function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_EVENT, onStoreChange);
  };
}

function browserTheme(): Theme {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

export function LandingThemeShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = useSyncExternalStore(subscribeTheme, browserTheme, () => "system");

  function toggleTheme() {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const current = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    const next = current === "dark" ? "light" : "dark";
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <div className="landing-page" data-theme={theme}>
      <header className="landing-nav-wrap">
        <nav className="landing-nav" aria-label="Navigasi landing page">
          <Link className="landing-brand" href="/" aria-label="FixFlow Campus, beranda">
            <span className="landing-brand-mark" aria-hidden="true">
              <Buildings size={19} weight="bold" />
            </span>
            <span>FixFlow <strong>Campus</strong></span>
          </Link>

          <div className="landing-nav-links">
            <a href="#alur">Alur kerja</a>
            <a href="#fitur">Fitur</a>
            <a href="#keamanan">Keamanan</a>
          </div>

          <div className="landing-nav-actions">
            <button
              className="theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label="Ganti tema terang atau gelap"
              title="Ganti tema"
            >
              <Sun className="theme-icon theme-icon-light" size={18} weight="bold" aria-hidden="true" />
              <MoonStars className="theme-icon theme-icon-dark" size={18} weight="bold" aria-hidden="true" />
            </button>
            <Link className="landing-nav-cta" href="/login">Masuk</Link>
          </div>
        </nav>
      </header>
      {children}
    </div>
  );
}
