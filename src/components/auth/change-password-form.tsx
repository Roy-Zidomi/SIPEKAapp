"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

export function ChangePasswordForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError(undefined);
    const form = new FormData(event.currentTarget);
    try {
      await mutateApi("/api/v1/auth/password", { password: form.get("password"), confirmation: form.get("confirmation") });
      router.replace("/app"); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Kata sandi gagal diperbarui."); }
    finally { setPending(false); }
  }
  return <form className="grid gap-5" onSubmit={submit}>
    <div><label className="form-label" htmlFor="new-password">Kata sandi baru</label><input className="form-control" id="new-password" name="password" type="password" minLength={12} autoComplete="new-password" required /></div>
    <div><label className="form-label" htmlFor="confirmation">Ulangi kata sandi</label><input className="form-control" id="confirmation" name="confirmation" type="password" minLength={12} autoComplete="new-password" required /></div>
    <p className="text-sm leading-6 text-[var(--foreground-muted)]">Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol. Jangan gunakan ulang kata sandi akun lain.</p>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    <button className="button button-primary" disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan kata sandi"}</button>
  </form>;
}
