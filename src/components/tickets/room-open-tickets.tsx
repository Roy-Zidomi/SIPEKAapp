"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import Link from "next/link";

import { formatDate } from "@/lib/format/datetime";
import { getApi, mutateApi } from "@/lib/http/client";
import { labelOf, ticketStatusLabels } from "@/lib/labels";

const collapsedCount = 3;

type OpenTicket = { id: string; ticket_number: string; title: string; status: string; submitted_at: string; affected: number; is_mine: boolean; is_following: boolean };

/**
 * Open reports in the chosen room, shown before a new report is written, so a
 * reporter with the same problem can follow the existing one instead.
 */
export function RoomOpenTickets({ roomId }: { roomId: string }) {
  const [result, setResult] = useState<{ roomId: string; items: OpenTicket[] }>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<string>();
  const [followed, setFollowed] = useState<string>();
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    getApi<{ items: OpenTicket[] }>(`/api/v1/rooms/${roomId}/open-tickets`)
      .then((data) => { if (!cancelled) setResult({ roomId, items: data.items }); })
      // The check only helps avoid duplicates; a failure must not block the report.
      .catch(() => { if (!cancelled) setResult({ roomId, items: [] }); });
    return () => { cancelled = true; };
  }, [roomId]);

  async function follow(ticket: OpenTicket) {
    setPending(ticket.id); setError(undefined);
    try {
      await mutateApi(`/api/v1/tickets/${ticket.id}/follow`, {});
      setResult((current) => current && {
        ...current,
        items: current.items.map((item) => item.id === ticket.id ? { ...item, is_following: true, affected: item.affected + 1 } : item),
      });
      setFollowed(ticket.ticket_number);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal mengikuti laporan.");
    } finally {
      setPending(undefined);
    }
  }

  const items = result?.roomId === roomId ? result.items : [];
  if (!items.length) return null;
  const shown = showAll ? items : items.slice(0, collapsedCount);
  return <section aria-labelledby="room-open-title" className="rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] p-4">
    <h2 className="card-title text-[var(--warning-text)]" id="room-open-title"><ClipboardText aria-hidden="true" className="card-title-icon" size={18} />Sudah ada {items.length} laporan aktif di ruangan ini</h2>
    <p className="mt-1 text-sm text-[var(--warning-text)]">Bila masalahnya sama, pilih <strong>Saya juga mengalami</strong>. Anda akan menerima kabar perkembangannya tanpa membuat laporan baru.</p>
    <ul className="mt-3 grid gap-2">
      {shown.map((ticket) => <li className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--surface)] p-3" key={ticket.id}>
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{ticket.ticket_number}</p>
          <p className="font-semibold">{ticket.title}</p>
          <p className="text-xs text-[var(--foreground-muted)]">{labelOf(ticketStatusLabels, ticket.status)} · dikirim {formatDate(ticket.submitted_at)} · {ticket.affected} orang terdampak</p>
        </div>
        {ticket.is_mine ? <Link className="button button-secondary button-compact" href={`/app/tickets/${ticket.id}`}>Laporan Anda</Link>
          : ticket.is_following ? <Link className="button button-secondary button-compact" href={`/app/tickets/${ticket.id}`}>Lihat progres</Link>
          : <button className="button button-primary button-compact" disabled={pending === ticket.id} type="button" onClick={() => void follow(ticket)}>{pending === ticket.id ? "Memproses…" : "Saya juga mengalami"}</button>}
      </li>)}
    </ul>
    {items.length > collapsedCount ? <button className="mt-3 text-sm font-semibold text-[var(--warning-text)] underline" type="button" onClick={() => setShowAll(!showAll)}>{showAll ? "Tampilkan lebih sedikit" : `Tampilkan semua (${items.length})`}</button> : null}
    {followed ? <p className="alert alert-info mt-3" role="status">Anda mengikuti {followed}. Tidak perlu membuat laporan baru bila masalahnya sama.</p> : null}
    {error ? <p className="alert alert-error mt-3" role="alert">{error}</p> : null}
  </section>;
}
