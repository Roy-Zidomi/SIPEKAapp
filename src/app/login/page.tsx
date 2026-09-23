import Link from "next/link";

import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/config/env";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const configured = isSupabaseConfigured();
  return (
    <main className="mx-auto grid min-h-[100dvh] max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
      <section className="max-w-xl">
        <Link className="text-sm font-semibold text-[var(--accent)]" href="/">FixFlow Campus</Link>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em]">Masuk ke ruang kerja fasilitas.</h1>
        <p className="mt-4 max-w-lg text-lg leading-8 text-[var(--foreground-muted)]">
          Setiap perubahan tersimpan sebagai riwayat: siapa yang menerima, mengerjakan, dan memverifikasi.
        </p>
        <div className="mt-8 grid max-w-lg gap-3 text-sm text-[var(--foreground-muted)] sm:grid-cols-3">
          <p className="border-l-2 border-[var(--accent)] pl-3">Laporan terstruktur</p>
          <p className="border-l-2 border-[var(--accent)] pl-3">Assignment berperiode</p>
          <p className="border-l-2 border-[var(--accent)] pl-3">Penutupan terverifikasi</p>
        </div>
      </section>
      <section className="panel mx-auto w-full max-w-md p-6 sm:p-8" aria-labelledby="login-title">
        <h2 id="login-title" className="text-2xl font-semibold tracking-[-0.02em]">Selamat datang</h2>
        <p className="mb-6 mt-2 text-sm text-[var(--foreground-muted)]">Masuk dengan akun Anda atau daftar mandiri sebagai pelapor.</p>
        {!configured ? (
          <div className="alert alert-warning" role="status">
            Environment Supabase belum dikonfigurasi. Lihat <code>.env.example</code> sebelum mencoba login.
          </div>
        ) : (
          <LoginForm />
        )}
      </section>
    </main>
  );
}
