// The colour theme a person picks for SIPEKA: light, dark, or whatever their
// device uses. The choice lives in a cookie, so pages rendered on the server
// arrive in the right theme without a flash, and the landing page's own key is
// kept in step so the public site and the app match.

export type ThemeChoice = "light" | "dark" | "system";

export const themeChoices: readonly ThemeChoice[] = ["light", "dark", "system"];
export const themeCookieName = "sipeka-theme";
/** Read by the landing page, which keeps its theme in localStorage. */
export const landingThemeStorageKey = "fixflow-landing-theme";

const oneYear = 60 * 60 * 24 * 365;

export function parseThemeChoice(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** Browser only: remembers the choice on this device. "system" forgets it. */
export function saveThemeChoice(choice: ThemeChoice) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = choice === "system"
    ? `${themeCookieName}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
    : `${themeCookieName}=${choice}; Path=/; Max-Age=${oneYear}; SameSite=Lax${secure}`;
  try {
    if (choice === "system") window.localStorage.removeItem(landingThemeStorageKey);
    else window.localStorage.setItem(landingThemeStorageKey, choice);
  } catch {
    // Storage can be blocked; the cookie still carries the choice for the app.
  }
}
