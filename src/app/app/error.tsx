"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="panel mx-auto max-w-xl p-6 sm:p-8" role="alert">
      <p className="eyebrow">Terjadi kendala</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em]">Halaman ini gagal dimuat.</h1>
      <p className="mt-3 leading-7 text-[var(--foreground-muted)]">
        Coba muat ulang. Bila masalah berlanjut, sampaikan kode di bawah kepada Administrator agar dapat ditelusuri.
      </p>
      {error.digest ? <p className="mt-4 font-mono text-sm">Kode: {error.digest}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <button className="button button-primary" onClick={() => retry()} type="button">Coba lagi</button>
        <Link className="button button-secondary" href="/app">Ke ringkasan</Link>
      </div>
    </section>
  );
}
