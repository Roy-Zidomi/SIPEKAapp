"use client";

// Replaces the root layout when it fails, so global styles are not available here.
// It follows the device's colour scheme, since the theme cookie is not read here.
const styles = `
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #f5f7fa; color: #17212b; font-family: system-ui, sans-serif; }
  main { max-width: 32rem; padding: 2rem; }
  h1 { margin: 0; font-size: 1.5rem; }
  .muted { color: #52606d; line-height: 1.6; }
  .digest { font-family: monospace; }
  button { border: 0; border-radius: 0.625rem; background: #0f766e; color: #fff; padding: 0.75rem 1.25rem; font-weight: 700; cursor: pointer; }
  @media (prefers-color-scheme: dark) {
    body { background: #0f1715; color: #e6efeb; }
    .muted { color: #a6b8b1; }
  }
`;

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="id">
      <head>
        <style>{styles}</style>
      </head>
      <body>
        <title>Terjadi kendala | SIPEKA</title>
        <main>
          <h1>SIPEKA sedang mengalami kendala.</h1>
          <p className="muted">
            Coba muat ulang halaman. Bila masalah berlanjut, sampaikan kode di bawah kepada Administrator.
          </p>
          {error.digest ? <p className="digest">Kode: {error.digest}</p> : null}
          <button onClick={() => retry()} type="button">
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
