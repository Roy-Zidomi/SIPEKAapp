import { ArrowUUpLeft, Chair, ClipboardText } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StatTile } from "@/components/analytics/charts";
import { ReadinessStatusBadge } from "@/components/readiness/readiness-status-badge";
import { TicketListItem } from "@/components/tickets/ticket-list";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { formatDate, formatDateTime } from "@/lib/format/datetime";
import { orNotFound } from "@/lib/http/page";
import { pageFromParam } from "@/lib/http/pagination";
import { formatDurationHours } from "@/modules/analytics/domain";
import { listTickets, parseTicketFilters } from "@/modules/tickets/list";
import { historyWindowDays, recurringThreshold, roomHistory } from "@/modules/rooms/history";

export const metadata: Metadata = { title: "Riwayat ruangan" };

export default async function RoomHistoryPage({ params, searchParams }: {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor(["COORDINATOR"]);
  const { roomId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) notFound();
  const query = await searchParams;
  const page = pageFromParam(typeof query.page === "string" ? query.page : undefined);
  const { history, tickets } = await orNotFound(withActorTransaction(actor, async (tx) => ({
    history: await roomHistory(tx, roomId),
    tickets: await listTickets(tx, "ALL", parseTicketFilters({ room: roomId }), page),
  })));
  const { room, readiness, stats, recurring, facilities } = history;

  return <div className="grid gap-6">
    <div>
      <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/tickets">← Kembali ke antrean</Link>
      <p className="eyebrow mt-5">Riwayat ruangan</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{room.name}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--foreground-muted)]">
        {room.building_name} · <span className="font-mono">{room.code}</span>
        {readiness ? <><span>·</span><ReadinessStatusBadge status={readiness.status} />{readiness.checked_at ? <span>diperiksa {formatDateTime(readiness.checked_at)}</span> : null}</> : null}
        {!room.is_active ? <span className="badge badge-danger">Nonaktif</span> : null}
      </p>
      <Link className="mt-3 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/readiness/${room.id}`}>Lihat kesiapan ruang</Link>
    </div>

    <section aria-label={`Ringkasan ${historyWindowDays} hari`} className="panel overflow-hidden">
      <div className="grid gap-px bg-[var(--border)] sm:grid-cols-2 xl:grid-cols-4">
        <StatTile hint={`${historyWindowDays} hari terakhir`} label="Laporan masuk" value={stats.received} />
        <StatTile hint="Saat ini" label="Masih terbuka" value={stats.open} />
        <StatTile hint={`${historyWindowDays} hari terakhir`} label="Ditutup" value={stats.closed} />
        <StatTile hint="Dari dikirim sampai ditutup" label="Median penyelesaian" value={formatDurationHours(stats.median_resolution_hours)} />
      </div>
    </section>

    {recurring.length ? <section aria-labelledby="recurring-title" className="rounded-[var(--radius-panel)] border border-[var(--danger-border)] bg-[var(--danger-soft)] p-5">
      <h2 className="card-title text-[var(--danger-text)]" id="recurring-title"><ArrowUUpLeft aria-hidden="true" className="card-title-icon" size={18} />Masalah berulang</h2>
      <p className="mt-1 text-sm text-[var(--danger-text)]">Kategori yang dilaporkan {recurringThreshold} kali atau lebih dalam {historyWindowDays} hari. Pertimbangkan pemeriksaan menyeluruh atau penggantian, bukan perbaikan satu per satu.</p>
      <ul className="mt-3 grid gap-2">{recurring.map((item) => <li className="rounded-[var(--radius-control)] bg-[var(--surface)] p-3 text-sm" key={item.category_name}><strong>{item.category_name}</strong>: {item.total} laporan, terakhir {formatDate(item.last_submitted_at)}</li>)}</ul>
    </section> : null}

    {facilities.length ? <section className="panel overflow-hidden">
      <div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-lg"><Chair aria-hidden="true" className="card-title-icon" size={20} />Fasilitas di ruangan ini</h2></div>
      <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Fasilitas</th><th>Laporan {historyWindowDays} hari</th><th>Terbuka</th></tr></thead><tbody>{facilities.map((facility) => <tr key={facility.id}><td><strong>{facility.name}</strong><br /><span className="font-mono">{facility.asset_code}</span></td><td className="tabular-nums">{facility.total}</td><td className="tabular-nums">{facility.open}</td></tr>)}</tbody></table></div>
    </section> : null}

    <section className="panel overflow-hidden">
      <div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-lg"><ClipboardText aria-hidden="true" className="card-title-icon" size={20} />Semua laporan</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Laporan fasilitas dan helpdesk di ruangan ini, terbaru lebih dahulu.</p></div>
      {tickets.items.length ? <ul className="divide-y divide-[var(--border)]">{tickets.items.map((ticket) => <TicketListItem key={ticket.id} ticket={ticket} />)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada laporan di ruangan ini.</p>}
    </section>
    <Pagination basePath={`/app/rooms/${room.id}`} params={{}} page={page.page} pageSize={page.page_size} total={tickets.total} shown={tickets.items.length} />
  </div>;
}
