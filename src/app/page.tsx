import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-5xl items-center px-5 py-12 sm:px-8">
      <section className="grid w-full gap-8 rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-panel)] md:grid-cols-[1.2fr_0.8fr] md:p-10">
        <div>
          <p className="mb-3 text-sm font-semibold text-[var(--accent)]">FixFlow Campus</p>
          <h1 className="max-w-xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            Pelaporan fasilitas dengan penanggung jawab dan riwayat yang jelas.
          </h1>
          <p className="mt-4 max-w-2xl leading-7 text-[var(--foreground-muted)]">
            Kelola laporan, penugasan internal atau vendor, pekerjaan, dan verifikasi dalam satu alur.
          </p>
          <Link
            className="mt-7 inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 font-semibold text-white hover:bg-[var(--accent-strong)] active:translate-y-px"
            href="/login"
          >
            Masuk ke aplikasi
          </Link>
        </div>
        <div className="rounded-[var(--radius-panel)] bg-[var(--surface-muted)] p-5">
          <h2 className="font-semibold">Status implementasi</h2>
          <dl className="mt-4 grid gap-4 text-sm">
            <div>
              <dt className="text-[var(--foreground-muted)]">Rilis</dt>
              <dd className="mt-1 font-medium">MVP lokal</dd>
            </div>
            <div>
              <dt className="text-[var(--foreground-muted)]">Deployment target</dt>
              <dd className="mt-1 font-medium">Vercel + Supabase free tier</dd>
            </div>
            <div>
              <dt className="text-[var(--foreground-muted)]">Data demo</dt>
              <dd className="mt-1 font-medium">Identitas fiktif</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
