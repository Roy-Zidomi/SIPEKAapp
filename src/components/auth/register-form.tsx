"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { PasswordInput } from "@/components/auth/password-input";

type ApiErrorBody = { error?: { message?: string; field_errors?: Record<string, string[]> } };

async function errorMessage(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
  const firstFieldError = Object.values(body.error?.field_errors ?? {}).flat()[0];
  return firstFieldError ?? body.error?.message ?? fallback;
}

/** `next` is a path already checked by safeReturnPath, such as the room page of a scanned QR code. */
export function RegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          display_name: form.get("display_name"),
          email: form.get("email"),
          password: form.get("password"),
          password_confirmation: form.get("password_confirmation"),
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Pendaftaran belum dapat diproses."));
      router.replace(next ?? "/app");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pendaftaran belum dapat diproses.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="grid gap-5" onSubmit={register} noValidate>
      <div>
        <label className="form-label" htmlFor="display_name">Nama lengkap</label>
        <input className="form-control" id="display_name" name="display_name" type="text" autoComplete="name" minLength={2} maxLength={120} required />
      </div>
      <div>
        <label className="form-label" htmlFor="register_email">Email</label>
        <input className="form-control" id="register_email" name="email" type="email" autoComplete="email" maxLength={254} required />
        <p className="mt-2 text-xs leading-5 text-[var(--foreground-muted)]">Email kampus maupun email umum seperti Gmail dan Outlook dapat digunakan.</p>
      </div>
      <div>
        <label className="form-label" htmlFor="register_password">Kata sandi</label>
        <PasswordInput id="register_password" name="password" autoComplete="new-password" minLength={12} maxLength={200} required />
        <p className="mt-2 text-xs leading-5 text-[var(--foreground-muted)]">Minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.</p>
      </div>
      <div>
        <label className="form-label" htmlFor="password_confirmation">Konfirmasi kata sandi</label>
        <PasswordInput id="password_confirmation" name="password_confirmation" autoComplete="new-password" minLength={12} maxLength={200} required />
      </div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? "Mendaftarkan..." : "Daftar sebagai pelapor"}
      </button>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]">
        Sudah memiliki akun? <Link className="font-semibold text-[var(--accent)] underline underline-offset-4" href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>Masuk</Link>
      </p>
    </form>
  );
}
