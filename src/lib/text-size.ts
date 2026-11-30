// How large the app's text is on this device. Like the theme, the choice lives in
// a cookie, so the server renders the chosen size on the first paint. Sizes scale
// the root font size, and the layout follows because it is set in rem.

export type TextSize = "sm" | "md" | "lg" | "xl";

export const textSizes: readonly TextSize[] = ["sm", "md", "lg", "xl"];
export const textSizeCookieName = "sipeka-text-size";
export const textSizePercent: Record<TextSize, number> = { sm: 90, md: 100, lg: 110, xl: 125 };

const oneYear = 60 * 60 * 24 * 365;

export function parseTextSize(value: unknown): TextSize {
  return textSizes.includes(value as TextSize) ? (value as TextSize) : "md";
}

/** The next smaller or larger size, or the same one at either end. */
export function stepTextSize(size: TextSize, direction: -1 | 1): TextSize {
  const index = textSizes.indexOf(size) + direction;
  return textSizes[Math.min(Math.max(index, 0), textSizes.length - 1)];
}

/** Browser only: remembers the size on this device. The default size forgets it. */
export function saveTextSize(size: TextSize) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = size === "md"
    ? `${textSizeCookieName}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
    : `${textSizeCookieName}=${size}; Path=/; Max-Age=${oneYear}; SameSite=Lax${secure}`;
}
