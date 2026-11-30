import "server-only";

import { cookies } from "next/headers";

import { parseTextSize, textSizeCookieName, type TextSize } from "@/lib/text-size";
import { parseThemeChoice, themeCookieName, type ThemeChoice } from "@/lib/theme";

/** The theme this device asked for. Reading it makes the page dynamic, as app pages already are. */
export async function requestThemeChoice(): Promise<ThemeChoice> {
  return parseThemeChoice((await cookies()).get(themeCookieName)?.value);
}

/** The text size this device asked for. */
export async function requestTextSize(): Promise<TextSize> {
  return parseTextSize((await cookies()).get(textSizeCookieName)?.value);
}
