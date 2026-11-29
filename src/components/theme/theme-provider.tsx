"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { saveThemeChoice, type ThemeChoice } from "@/lib/theme";

type ThemeContextValue = { theme: ThemeChoice; setTheme: (choice: ThemeChoice) => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Renders the element that carries `data-theme`; the stylesheet picks the colour
 * scheme of the whole page from it. `initial` comes from the request cookie, so the
 * first paint already has the chosen theme.
 */
export function ThemeProvider({ initial, className, children }: {
  initial: ThemeChoice;
  className: string;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState(initial);
  const setTheme = useCallback((choice: ThemeChoice) => {
    setThemeState(choice);
    saveThemeChoice(choice);
  }, []);
  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>
    <div className={className} data-theme={theme}>{children}</div>
  </ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it");
  return value;
}
