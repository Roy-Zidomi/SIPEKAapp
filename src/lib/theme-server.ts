import "server-only";

import { cookies } from "next/headers";

import { parseThemeChoice, themeCookieName, type ThemeChoice } from "@/lib/theme";

/** The theme this device asked for. Reading it makes the page dynamic, as app pages already are. */
export async function requestThemeChoice(): Promise<ThemeChoice> {
  return parseThemeChoice((await cookies()).get(themeCookieName)?.value);
}
