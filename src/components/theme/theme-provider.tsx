"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { saveTextSize, type TextSize } from "@/lib/text-size";
import { saveThemeChoice, type ThemeChoice } from "@/lib/theme";

type ThemeContextValue = {
  theme: ThemeChoice;
  setTheme: (choice: ThemeChoice) => void;
  textSize: TextSize;
  setTextSize: (size: TextSize) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Renders the element that carries `data-theme` and `data-text-size`; the
 * stylesheet picks the colour scheme and the root font size of the whole page
 * from it. Both initial values come from request cookies, so the first paint
 * already has the chosen theme and size.
 */
export function ThemeProvider({ initial, initialTextSize = "md", className, children }: {
  initial: ThemeChoice;
  initialTextSize?: TextSize;
  className: string;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState(initial);
  const [textSize, setTextSizeState] = useState(initialTextSize);
  const setTheme = useCallback((choice: ThemeChoice) => {
    setThemeState(choice);
    saveThemeChoice(choice);
  }, []);
  const setTextSize = useCallback((size: TextSize) => {
    setTextSizeState(size);
    saveTextSize(size);
  }, []);
  const value = useMemo(() => ({ theme, setTheme, textSize, setTextSize }), [theme, setTheme, textSize, setTextSize]);
  return <ThemeContext.Provider value={value}>
    <div className={className} data-text-size={textSize} data-theme={theme}>{children}</div>
  </ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it");
  return value;
}
