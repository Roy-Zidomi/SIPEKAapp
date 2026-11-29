// The Content-Security-Policy of every response, built per request by the proxy.
//
// Scripts need a fresh nonce: Next.js reads it from the request's policy while
// rendering and puts it on its own scripts, including the inline RSC payload,
// and 'strict-dynamic' lets those scripts load the page's chunks. An injected
// inline script has no nonce and does not run. Styles keep 'unsafe-inline'
// because React renders style attributes (chart bars, calendar blocks), which
// a nonce cannot cover, and CSS cannot run code.

export function createNonce(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64");
}

function originOf(url: string | undefined): string {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
}

export function contentSecurityPolicy({ nonce, supabaseUrl, development }: {
  nonce: string;
  supabaseUrl?: string;
  development: boolean;
}): string {
  const supabase = originOf(supabaseUrl);
  const realtime = supabase.startsWith("https://") ? ` ${supabase.replace("https://", "wss://")}` : "";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `connect-src 'self'${supabase ? ` ${supabase}${realtime}` : ""}`,
    `img-src 'self' data: blob:${supabase ? ` ${supabase}` : ""}`,
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    // React's development build needs eval for its error overlays; production never does.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Named explicitly: with 'strict-dynamic' the browser would not take 'self' from script-src for the service worker.
    "worker-src 'self'",
    "manifest-src 'self'",
    // Only when Supabase is served over HTTPS: against local http Storage the
    // browser would rewrite signed image URLs to https and every photo would fail.
    ...(supabase.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
