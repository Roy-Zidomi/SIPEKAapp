import type { Metadata } from "next";
import Link from "next/link";

import { RegisterForm } from "@/components/auth/register-form";
import { isSupabaseConfigured } from "@/lib/config/env";
import { safeReturnPath } from "@/lib/http/return-path";
import { ThemeScope } from "@/components/theme/theme-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daftar sebagai Pelapor",
  description: "Buat akun Pelapor SIPEKA Campus dan langsung mulai membuat laporan.",
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const configured = isSupabaseConfigured();
  const next = safeReturnPath((await searchParams).next) ?? undefined;

  return (
    <ThemeScope><main className="mx-auto grid min-h-[100dvh] max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
      <section className="max-w-xl">
        <Link className="text-sm font-semibold text-[var(--accent)]" href="/">SIPEKA Campus</Link>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">Buat akun pelapor.</h1>
        <p className="mt-4 max-w-lg text-lg leading-8 text-[var(--foreground-muted)]">
          Mahasiswa, dosen, tenaga kependidikan, dan warga kampus lainnya dapat melaporkan fasilitas dengan email yang aktif.
        </p>
        <div className="mt-8 max-w-lg border-l-2 border-[var(--accent)] pl-4 text-sm leading-6 text-[var(--foreground-muted)]">
          Registrasi publik selalu mendapat peran Pelapor. Akun koordinator, teknisi, administrator, dan akses vendor dikelola terpisah.
        </div>
      </section>
      <section className="panel mx-auto w-full max-w-lg p-6 sm:p-8" aria-labelledby="register-title">
        <h2 id="register-title" className="text-2xl font-semibold tracking-[-0.02em]">Registrasi pelapor</h2>
        <p className="mb-6 mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Lengkapi data untuk membuat akun dan langsung masuk sebagai Pelapor.</p>
        {!configured ? (
          <div className="alert alert-warning" role="status">
            Variabel lingkungan Supabase belum dikonfigurasi. Lihat <code>.env.example</code> sebelum mencoba registrasi.
          </div>
        ) : (
          <RegisterForm next={next} />
        )}
      </section>
    </main></ThemeScope>
  );
}
