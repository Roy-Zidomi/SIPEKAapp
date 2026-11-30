import "server-only";

import { cookies } from "next/headers";

import { parseSidebarState, sidebarCookieName, type SidebarState } from "@/lib/sidebar";
import { parseThemeChoice, themeCookieName, type ThemeChoice } from "@/lib/theme";

/** The theme this device asked for. Reading it makes the page dynamic, as app pages already are. */
export async function requestThemeChoice(): Promise<ThemeChoice> {
  return parseThemeChoice((await cookies()).get(themeCookieName)?.value);
}

/** Whether this device keeps the desktop sidebar collapsed to icons. */
export async function requestSidebarState(): Promise<SidebarState> {
  return parseSidebarState((await cookies()).get(sidebarCookieName)?.value);
}
