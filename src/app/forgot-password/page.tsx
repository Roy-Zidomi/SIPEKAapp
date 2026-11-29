import type { Metadata } from "next";
import Link from "next/link";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { isSupabaseConfigured } from "@/lib/config/env";
import { ThemeScope } from "@/components/theme/theme-scope";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lupa Kata Sandi",
  description: "Pulihkan kata sandi SIPEKA Campus menggunakan OTP email.",
};

export default function ForgotPasswordPage() {
  const configured = isSupabaseConfigured();
  const localOtpInbox = process.env.NODE_ENV === "development" ? "http://127.0.0.1:54324" : undefined;

  return (
    <ThemeScope><main className="mx-auto grid min-h-[100dvh] max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
      <section className="max-w-xl">
        <Link className="text-sm font-semibold text-[var(--accent)]" href="/">SIPEKA Campus</Link>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em] sm:text-5xl">Pulihkan akses akun.</h1>
        <p className="mt-4 max-w-lg text-lg leading-8 text-[var(--foreground-muted)]">OTP email hanya digunakan ketika Anda lupa kata sandi. Registrasi Pelapor tidak memerlukan OTP.</p>
      </section>
      <section className="panel mx-auto w-full max-w-lg p-6 sm:p-8" aria-labelledby="recovery-title">
        <h2 id="recovery-title" className="text-2xl font-semibold tracking-[-0.02em]">Lupa kata sandi</h2>
        <p className="mb-6 mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Masukkan email akun untuk menerima kode pemulihan.</p>
        {!configured ? (
          <div className="alert alert-warning" role="status">Environment Supabase belum dikonfigurasi. Lihat <code>.env.example</code> sebelum mencoba pemulihan akun.</div>
        ) : (
          <ForgotPasswordForm localOtpInbox={localOtpInbox} />
        )}
      </section>
    </main></ThemeScope>
  );
}
