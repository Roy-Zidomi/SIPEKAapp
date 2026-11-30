"use client";

import { EnvelopeSimple } from "@phosphor-icons/react";
import { useState } from "react";

import { mutateApi } from "@/lib/http/client";

export type EmailPreferenceState = { configured: boolean; enabled: boolean; email: string };

export function EmailNotificationControl({ initial }: { initial: EmailPreferenceState }) {
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();

  async function change(enabled: boolean) {
    setPending(true); setMessage(undefined); setError(undefined);
    try {
      setState(await mutateApi<EmailPreferenceState>("/api/v1/notifications/email-preference", { enabled }, "PUT"));
      setMessage(enabled ? "Notifikasi email diaktifkan." : "Notifikasi email dinonaktifkan.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pengaturan email gagal disimpan.");
    } finally { setPending(false); }
  }

  const description = state.enabled
    ? state.configured
      ? `Salinan setiap notifikasi dikirim ke ${state.email}.`
      : `Aktif untuk ${state.email}, tetapi server belum dapat mengirim email. Notifikasi di aplikasi tetap aktif.`
    : state.configured
      ? `Terima salinan notifikasi di ${state.email}. Email hanya memuat judul dan tautan; detailnya tetap dibuka setelah masuk.`
      : "Server belum dikonfigurasi untuk mengirim email. Notifikasi di aplikasi tetap aktif.";

  return <section aria-labelledby="email-notification-title" className="panel mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
    <div className="min-w-0 max-w-2xl">
      <h2 className="card-title" id="email-notification-title"><EnvelopeSimple aria-hidden="true" className="card-title-icon" size={18} />Notifikasi email</h2>
      <p className="mt-1 text-sm text-[var(--foreground-muted)] [overflow-wrap:anywhere]">{description}</p>
      {message ? <p className="mt-2 text-sm text-[var(--success)]" role="status">{message}</p> : null}
      {error ? <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{error}</p> : null}
    </div>
    {state.enabled
      ? <button className="button button-secondary" disabled={pending} type="button" onClick={() => change(false)}>{pending ? "Memproses…" : "Nonaktifkan email"}</button>
      : state.configured
        ? <button className="button button-primary" disabled={pending} type="button" onClick={() => change(true)}>{pending ? "Mengaktifkan…" : "Aktifkan email"}</button>
        : null}
  </section>;
}
