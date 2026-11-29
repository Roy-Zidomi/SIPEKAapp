"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type ApiErrorBody = { error?: { message?: string; field_errors?: Record<string, string[]> } };

/** `next` is a path already checked by safeReturnPath, such as the room page of a scanned QR code. */
export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (!response.ok) {
        const body = (await response.json()) as ApiErrorBody;
        throw new Error(body.error?.message ?? "Tidak dapat masuk saat ini.");
      }
      router.replace(next ?? "/app");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tidak dapat masuk saat ini.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="grid gap-5" onSubmit={submit} noValidate>
      <div>
        <label className="form-label" htmlFor="email">Email</label>
        <input className="form-control" id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div>
        <div className="flex items-center justify-between gap-3">
          <label className="form-label" htmlFor="password">Kata sandi</label>
          <Link className="mb-1 text-xs font-semibold text-[var(--accent)] underline underline-offset-4" href="/forgot-password">Lupa kata sandi?</Link>
        </div>
        <input className="form-control" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? "Memeriksa..." : "Masuk"}
      </button>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]">
        Belum memiliki akun? <Link className="font-semibold text-[var(--accent)] underline underline-offset-4" href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}>Daftar sebagai pelapor</Link>
      </p>
    </form>
  );
}
