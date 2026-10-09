import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Data tidak ditemukan" };

// Rendered inside the app layout, so navigation stays available.
export default function AppNotFound() {
  return (
    <section className="panel mx-auto max-w-xl p-6 sm:p-8">
      <p className="eyebrow">Tidak ditemukan</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em]">Data yang Anda cari tidak tersedia.</h1>
      <p className="mt-3 leading-7 text-[var(--foreground-muted)]">
        Tautan mungkin keliru, data sudah dihapus, atau data tersebut tidak dapat diakses dengan akun Anda.
      </p>
      <Link className="button button-primary mt-6" href="/app">Ke ringkasan</Link>
    </section>
  );
}
