"use client";

import { Buildings, List, MoonStars, Sun, X, ArrowRight } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { landingThemeStorageKey as THEME_STORAGE_KEY, saveThemeChoice } from "@/lib/theme";

type Theme = "system" | "light" | "dark";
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
  if (typeof window === "undefined") return "system";
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

const navItems = [
  { href: "#beranda", label: "Beranda", id: "beranda" },
  { href: "#tentang", label: "Tentang", id: "tentang" },
  { href: "#alur", label: "Alur Kerja", id: "alur" },
  { href: "#fitur", label: "Fitur", id: "fitur" },
  { href: "#faq", label: "FAQ", id: "faq" },
] as const;

export function LandingThemeShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = useSyncExternalStore(subscribeTheme, browserTheme, () => "system");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("beranda");

  function toggleTheme() {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const current = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    const next = current === "dark" ? "light" : "dark";
    // Also sets the app's theme cookie, so signing in keeps the same look.
    saveThemeChoice(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  // Scrollspy to automatically highlight the current section in navbar
  useEffect(() => {
    const sectionIds = ["beranda", "tentang", "alur", "fitur", "faq"];
    function handleScroll() {
      const scrollPosition = window.scrollY + 160;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el) {
          const top = el.offsetTop;
          if (scrollPosition >= top) {
            setActiveSection(sectionIds[i]);
            return;
          }
        }
      }
      setActiveSection("beranda");
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close mobile menu on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [mobileMenuOpen]);

  function handleNavClick() {
    setMobileMenuOpen(false);
  }

  return (
    <div className="landing-page" data-theme={theme}>
      <header className="landing-nav-wrap">
        <nav className="landing-nav" aria-label="Navigasi landing page SIPEKA">
          <Link className="landing-brand" href="/" aria-label="SIPEKA Campus, beranda">
            <span className="landing-brand-mark" aria-hidden="true">
              <Buildings size={19} weight="bold" />
            </span>
            <span>
              SIPEKA <strong>Campus</strong>
            </span>
          </Link>

          {/* Desktop Navigation Links with Active State & Sliding Indicator */}
          <div className="landing-nav-links" role="menubar">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  href={item.href}
                  key={item.href}
                  onClick={() => setActiveSection(item.id)}
                  className={`landing-nav-item ${isActive ? "landing-nav-item-active" : ""}`}
                  aria-current={isActive ? "page" : undefined}
                >
                  <span className="nav-item-label">{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="active-nav-underline"
                      className="nav-active-underline"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      aria-hidden="true"
                    />
                  )}
                </a>
              );
            })}
          </div>

          {/* Desktop & Header Action Area */}
          <div className="landing-nav-actions">
            <button
              className="theme-toggle header-theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label="Ganti tema terang atau gelap"
              title="Ganti tema"
            >
              <Sun className="theme-icon theme-icon-light" size={18} weight="bold" aria-hidden="true" />
              <MoonStars className="theme-icon theme-icon-dark" size={18} weight="bold" aria-hidden="true" />
            </button>
            <Link className="landing-nav-cta header-nav-cta" href="/login">
              Masuk
            </Link>

            {/* Mobile Hamburger Button */}
            <button
              className="mobile-hamburger-btn"
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? (
                <X size={22} weight="bold" aria-hidden="true" />
              ) : (
                <List size={22} weight="bold" aria-hidden="true" />
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Drawer Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="mobile-nav-container" id="mobile-nav-drawer">
            {/* Backdrop */}
            <motion.div
              className="mobile-nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />

            {/* Drawer */}
            <motion.div
              className="mobile-nav-drawer"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi mobile SIPEKA"
            >
              <div className="mobile-drawer-header">
                <div className="landing-brand">
                  <span className="landing-brand-mark" aria-hidden="true">
                    <Buildings size={18} weight="bold" />
                  </span>
                  <span>
                    SIPEKA <strong>Campus</strong>
                  </span>
                </div>
                <button
                  className="mobile-drawer-close"
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                >
                  <X size={20} weight="bold" />
                </button>
              </div>

              <div className="mobile-drawer-body">
                <p className="mobile-drawer-section-title">Menu Navigasi</p>
                <ul className="mobile-nav-list">
                  {navItems.map((item, index) => {
                    const isActive = activeSection === item.id;
                    return (
                      <motion.li
                        key={item.href}
                        initial={{ opacity: 0, x: 15 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.05 * (index + 1), duration: 0.25 }}
                      >
                        <a
                          href={item.href}
                          onClick={() => {
                            setActiveSection(item.id);
                            handleNavClick();
                          }}
                          className={`mobile-nav-item ${isActive ? "mobile-nav-item-active" : ""}`}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <span>{item.label}</span>
                          <ArrowRight size={16} weight="bold" className="mobile-nav-arrow" aria-hidden="true" />
                        </a>
                      </motion.li>
                    );
                  })}
                </ul>

                <div className="mobile-drawer-footer">
                  <div className="mobile-theme-row">
                    <span>Mode Tampilan</span>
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
                  </div>

                  <div className="mobile-action-buttons">
                    <Link
                      href="/login"
                      onClick={handleNavClick}
                      className="landing-button landing-button-secondary w-full text-center"
                    >
                      Masuk ke Akun
                    </Link>
                    <Link
                      href="/register"
                      onClick={handleNavClick}
                      className="landing-button landing-button-primary w-full text-center"
                    >
                      Daftar sebagai Pelapor <ArrowRight size={16} weight="bold" />
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {children}
    </div>
  );
}
