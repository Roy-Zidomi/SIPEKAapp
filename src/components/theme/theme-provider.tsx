"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { saveSidebarState, type SidebarState } from "@/lib/sidebar";
import { saveThemeChoice, type ThemeChoice } from "@/lib/theme";

type ThemeContextValue = {
  theme: ThemeChoice;
  setTheme: (choice: ThemeChoice) => void;
  sidebar: SidebarState;
  setSidebar: (state: SidebarState) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Renders the element that carries `data-theme` and `data-sidebar`; the stylesheet
 * picks the colour scheme and the sidebar width from it. Both initial values come
 * from request cookies, so the first paint already shows the chosen theme and width.
 */
export function ThemeProvider({ initial, initialSidebar = "expanded", className, children }: {
  initial: ThemeChoice;
  initialSidebar?: SidebarState;
  className: string;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState(initial);
  const [sidebar, setSidebarState] = useState(initialSidebar);
  const setTheme = useCallback((choice: ThemeChoice) => {
    setThemeState(choice);
    saveThemeChoice(choice);
  }, []);
  const setSidebar = useCallback((state: SidebarState) => {
    setSidebarState(state);
    saveSidebarState(state);
  }, []);
  const value = useMemo(() => ({ theme, setTheme, sidebar, setSidebar }), [theme, setTheme, sidebar, setSidebar]);
  return <ThemeContext.Provider value={value}>
    <div className={className} data-sidebar={sidebar} data-theme={theme}>{children}</div>
  </ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it");
  return value;
}
