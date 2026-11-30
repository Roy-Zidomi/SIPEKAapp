"use client";

import { Copy } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { StatusBadge } from "@/components/tickets/status-badge";
import { mutateApi } from "@/lib/http/client";
import type { DuplicateTarget } from "@/modules/tickets/queries";

/**
 * Shown on a report rejected as a duplicate (PRD FR-022). Its reporter sees only the
 * main report's number, title and status and may choose to follow it; nothing is
 * followed automatically (BR-024).
 */
export function DuplicateNotice({ target, canOpen }: { target: DuplicateTarget; canOpen: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function follow() {
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/tickets/${target.id}/follow`, {});
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal mengikuti laporan utama.");
    } finally {
      setPending(false);
    }
  }

  return <section className="panel p-5 sm:p-6" aria-labelledby="duplicate-title">
    <h2 id="duplicate-title" className="card-title text-lg"><Copy aria-hidden="true" className="card-title-icon" size={20} />Ditangani bersama laporan lain</h2>
    <p className="mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Masalah yang sama sudah dilaporkan, sehingga laporan ini ditutup dan penanganannya dilakukan melalui laporan utama berikut.</p>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border)] p-4">
      <div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{target.ticket_number}</p><p className="mt-1 font-semibold">{target.title}</p></div>
      <StatusBadge status={target.status} />
    </div>
    <div className="mt-4">
      {canOpen || target.is_mine ? <Link className="button button-secondary" href={`/app/tickets/${target.id}`}>Buka laporan utama</Link>
        : target.is_following ? <Link className="button button-secondary" href={`/app/tickets/${target.id}`}>Lihat progres laporan utama</Link>
          : target.can_follow ? <button className="button button-primary" disabled={pending} type="button" onClick={() => void follow()}>{pending ? "Memproses…" : "Ikuti perkembangan laporan utama"}</button>
            : null}
    </div>
    {error ? <p className="alert alert-error mt-3" role="alert">{error}</p> : null}
  </section>;
}
