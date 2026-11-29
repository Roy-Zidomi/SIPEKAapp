const base = "http://sipeka.invalid";

/**
 * Where to go after signing in or registering, taken from a `next` parameter.
 * Only paths inside the app (`/app` and below) are accepted, so a crafted link
 * cannot send someone to another site; anything else yields null.
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 300) return null;
  // Protocol-relative URLs, backslashes, dot segments and control or space characters are refused outright.
  if (value.includes("//") || value.includes("\\") || value.includes("..")) return null;
  if ([...value].some((char) => char.charCodeAt(0) <= 0x20 || char.charCodeAt(0) === 0x7f)) return null;
  if (value !== "/app" && !value.startsWith("/app/") && !value.startsWith("/app?")) return null;
  try {
    const url = new URL(value, base);
    if (url.origin !== base || (url.pathname !== "/app" && !url.pathname.startsWith("/app/"))) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
