// Whether the desktop sidebar shows labels or only icons, chosen per device. Like the
// theme, the choice lives in a cookie, so the server renders it on the first paint.

export type SidebarState = "expanded" | "collapsed";

export const sidebarCookieName = "sipeka-sidebar";

const oneYear = 60 * 60 * 24 * 365;

export function parseSidebarState(value: unknown): SidebarState {
  return value === "collapsed" ? "collapsed" : "expanded";
}

/** Browser only: remembers the state on this device. The expanded default forgets it. */
export function saveSidebarState(state: SidebarState) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = state === "collapsed"
    ? `${sidebarCookieName}=collapsed; Path=/; Max-Age=${oneYear}; SameSite=Lax${secure}`
    : `${sidebarCookieName}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
