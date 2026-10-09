"use client";

// Replaces the root layout when it fails, so global styles are not available here.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="id">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#f5f7fa", color: "#17212b", fontFamily: "system-ui, sans-serif" }}>
        <title>Terjadi kendala | SIPEKA</title>
        <main style={{ maxWidth: "32rem", padding: "2rem" }}>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>SIPEKA sedang mengalami kendala.</h1>
          <p style={{ color: "#52606d", lineHeight: 1.6 }}>
            Coba muat ulang halaman. Bila masalah berlanjut, sampaikan kode di bawah kepada Administrator.
          </p>
          {error.digest ? <p style={{ fontFamily: "monospace" }}>Kode: {error.digest}</p> : null}
          <button
            onClick={() => retry()}
            style={{ border: 0, borderRadius: "0.625rem", background: "#0f766e", color: "#fff", padding: "0.75rem 1.25rem", fontWeight: 700, cursor: "pointer" }}
            type="button"
          >
            Coba lagi
          </button>
        </main>
      </body>
    </html>
  );
}
