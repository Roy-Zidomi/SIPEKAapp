"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { mutateApi } from "@/lib/http/client";

type Step = "email" | "otp" | "password";
type ApiErrorBody = { error?: { message?: string; field_errors?: Record<string, string[]> } };

async function errorMessage(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
  const firstFieldError = Object.values(body.error?.field_errors ?? {}).flat()[0];
  return firstFieldError ?? body.error?.message ?? fallback;
}

export function ForgotPasswordForm({ localOtpInbox }: Readonly<{ localOtpInbox?: string }>) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setMessage(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const normalizedEmail = String(form.get("email") ?? "").trim().toLowerCase();

    try {
      const response = await fetch("/api/v1/auth/password/reset/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "OTP pemulihan belum dapat dikirim."));
      setEmail(normalizedEmail);
      setStep("otp");
      setMessage("Jika email terdaftar, OTP enam digit telah dikirim.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "OTP pemulihan belum dapat dikirim.");
    } finally {
      setPending(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setMessage(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/v1/auth/password/reset/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, token: form.get("token") }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "OTP tidak dapat diverifikasi."));
      setStep("password");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "OTP tidak dapat diverifikasi.");
    } finally {
      setPending(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);

    try {
      await mutateApi("/api/v1/auth/password", {
        password: form.get("password"),
        confirmation: form.get("confirmation"),
      });
      router.replace("/app");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kata sandi belum dapat diperbarui.");
    } finally {
      setPending(false);
    }
  }

  if (step === "password") {
    return (
      <form className="grid gap-5" onSubmit={updatePassword} noValidate>
        <div>
          <label className="form-label" htmlFor="recovery_password">Kata sandi baru</label>
          <input className="form-control" id="recovery_password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={200} required autoFocus />
          <p className="mt-2 text-xs leading-5 text-[var(--foreground-muted)]">Minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.</p>
        </div>
        <div>
          <label className="form-label" htmlFor="recovery_confirmation">Konfirmasi kata sandi baru</label>
          <input className="form-control" id="recovery_confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={200} required />
        </div>
        {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Menyimpan..." : "Simpan kata sandi baru"}</button>
      </form>
    );
  }

  if (step === "otp") {
    return (
      <form className="grid gap-5" onSubmit={verifyOtp} noValidate>
        <div>
          <p className="form-label">Email tujuan</p>
          <p className="break-all rounded-[var(--radius-control)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm font-semibold">{email}</p>
        </div>
        <div>
          <label className="form-label" htmlFor="recovery_token">OTP enam digit</label>
          <input className="form-control text-center font-mono text-xl tracking-[0.35em]" id="recovery_token" name="token" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoFocus />
          <p className="mt-2 text-xs leading-5 text-[var(--foreground-muted)]">Kode berlaku selama 10 menit dan hanya dapat digunakan sekali.</p>
        </div>
        {message ? <p className="alert alert-info" role="status">{message}</p> : null}
        {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Memverifikasi..." : "Verifikasi OTP"}</button>
        <button className="button button-secondary" type="button" disabled={pending} onClick={() => { setStep("email"); setError(undefined); setMessage(undefined); }}>Kembali dan kirim ulang</button>
        {localOtpInbox ? (
          <p className="text-sm leading-6 text-[var(--foreground-muted)]">Pengembangan lokal: <a className="font-semibold text-[var(--accent)] underline underline-offset-4" href={localOtpInbox} target="_blank" rel="noreferrer">buka inbox OTP lokal</a>.</p>
        ) : null}
      </form>
    );
  }

  return (
    <form className="grid gap-5" onSubmit={requestOtp} noValidate>
      <div>
        <label className="form-label" htmlFor="recovery_email">Email akun</label>
        <input className="form-control" id="recovery_email" name="email" type="email" autoComplete="email" defaultValue={email} maxLength={254} required autoFocus />
      </div>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]">Kami akan mengirim OTP hanya untuk mengatur ulang kata sandi.</p>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Mengirim..." : "Kirim OTP pemulihan"}</button>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]">Ingat kata sandi? <Link className="font-semibold text-[var(--accent)] underline underline-offset-4" href="/login">Kembali ke halaman masuk</Link></p>
    </form>
  );
}
