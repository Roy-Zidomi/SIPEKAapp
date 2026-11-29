import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { requirePageActor } from "@/lib/auth/actor";
import { ThemeScope } from "@/components/theme/theme-scope";

export const metadata: Metadata = { title: "Ganti kata sandi" };

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  await requirePageActor(undefined, { allowPasswordChange: true });
  return <ThemeScope><main className="mx-auto flex min-h-[100dvh] max-w-md items-center px-5 py-10"><section className="panel w-full p-6 sm:p-8"><p className="eyebrow">Keamanan akun</p><h1 className="mt-2 text-2xl font-semibold">Ganti kata sandi sementara</h1><p className="mb-6 mt-3 text-sm leading-6 text-[var(--foreground-muted)]">Kata sandi dari Administrator hanya untuk masuk pertama kali. Akses fitur dibuka setelah Anda membuat kata sandi sendiri.</p><ChangePasswordForm /></section></main></ThemeScope>;
}
