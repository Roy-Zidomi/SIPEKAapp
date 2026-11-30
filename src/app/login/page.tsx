import type { Metadata } from "next";
import Link from "next/link";

import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/config/env";
import { safeReturnPath } from "@/lib/http/return-path";
import { ThemeScope } from "@/components/theme/theme-scope";

export const metadata: Metadata = { title: "Masuk" };

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string; next?: string }> }) {
  const configured = isSupabaseConfigured();
  const { reason, next: requested } = await searchParams;
  const next = safeReturnPath(requested) ?? undefined;
  return (
    <ThemeScope><main className="mx-auto grid min-h-[100dvh] max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
      <section className="max-w-xl">
        <Link className="text-sm font-semibold text-[var(--accent)]" href="/">SIPEKA Campus</Link>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em]">Masuk ke ruang kerja fasilitas.</h1>
        <p className="mt-4 max-w-lg text-lg leading-8 text-[var(--foreground-muted)]">
          Setiap perubahan tersimpan sebagai riwayat: siapa yang menerima, mengerjakan, dan memverifikasi.
        </p>
        <div className="mt-8 grid max-w-lg gap-3 text-sm text-[var(--foreground-muted)] sm:grid-cols-3">
          <p className="border-l-2 border-[var(--accent)] pl-3">Laporan terstruktur</p>
          <p className="border-l-2 border-[var(--accent)] pl-3">Penugasan berperiode</p>
          <p className="border-l-2 border-[var(--accent)] pl-3">Penutupan terverifikasi</p>
        </div>
      </section>
      <section className="panel mx-auto w-full max-w-md p-6 sm:p-8" aria-labelledby="login-title">
        <h2 id="login-title" className="text-2xl font-semibold tracking-[-0.02em]">Selamat datang</h2>
        <p className="mb-6 mt-2 text-sm text-[var(--foreground-muted)]">Masuk dengan akun Anda atau daftar mandiri sebagai pelapor.</p>
        {reason === "session" ? <p className="alert alert-info mb-5" role="status">Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.</p> : null}
        {next?.startsWith("/app/readiness/") ? <p className="alert alert-info mb-5" role="status">Masuk untuk melihat status ruang yang Anda pindai dan melaporkan masalah di sana.</p> : null}
        {!configured ? (
          <div className="alert alert-warning" role="status">
            Variabel lingkungan Supabase belum dikonfigurasi. Lihat <code>.env.example</code> sebelum mencoba masuk.
          </div>
        ) : (
          <LoginForm next={next} />
        )}
      </section>
    </main></ThemeScope>
  );
}
