"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ApiErrorBody = { error?: { message?: string; field_errors?: Record<string, string[]> } };

export function LoginForm() {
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
      router.replace("/app");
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
        <label className="form-label" htmlFor="password">Kata sandi</label>
        <input className="form-control" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]">
        Akun dibuat oleh administrator unit. Hubungi pengelola bila akses belum aktif.
      </p>
    </form>
  );
}
