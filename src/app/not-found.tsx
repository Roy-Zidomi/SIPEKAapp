import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[100dvh] max-w-xl place-items-center px-5 py-10">
      <section className="panel w-full p-6 sm:p-8">
        <p className="eyebrow">404</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em]">Halaman tidak ditemukan.</h1>
        <p className="mt-3 leading-7 text-[var(--foreground-muted)]">Periksa kembali alamatnya, atau lanjutkan dari ruang kerja SIPEKA.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link className="button button-primary" href="/app">Ke ruang kerja</Link>
          <Link className="button button-secondary" href="/">Beranda</Link>
        </div>
      </section>
    </main>
  );
}
