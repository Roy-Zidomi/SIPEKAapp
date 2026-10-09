import type { Metadata } from "next";
import Link from "next/link";

import { StatusBadge } from "@/components/tickets/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { formatDate } from "@/lib/format/datetime";
import { pageFromParam, toPage } from "@/lib/http/pagination";

export const metadata: Metadata = { title: "Laporan fasilitas" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const query = await searchParams;
  const q = (query.q ?? "").trim().slice(0, 100);
  const status = (query.status ?? "").trim().slice(0, 24);
  const page = pageFromParam(query.page);
  const tickets = toPage(await withActorTransaction(actor, (tx) => tx<Array<Record<string, unknown> & { total_count: number }>>`
    select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority,
      ticket.urgent_flag, ticket.submitted_at, ticket.version, ticket.location_snapshot,
      count(*) over()::int as total_count
    from app.tickets ticket
    join app.service_domains domain on domain.id = ticket.service_domain_id
    where domain.code = 'FACILITY'
      and (${status} = '' or ticket.status = ${status})
      and (${q} = '' or ticket.ticket_number ilike ${`%${q}%`} or ticket.title ilike ${`%${q}%`})
    order by ticket.submitted_at desc, ticket.id desc
    limit ${page.page_size} offset ${page.offset}
  `), page);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Laporan fasilitas</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "REPORTER" ? "Laporan Anda" : actor.role === "TECHNICIAN" ? "Penugasan Anda" : "Antrean operasional"}</h1></div>
        {actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/tickets/new">Buat laporan</Link> : null}
      </div>
      <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_13rem_auto]" method="get">
        <input className="form-control" name="q" defaultValue={q} aria-label="Cari laporan" placeholder="Cari nomor atau judul" />
        <select className="form-control" name="status" defaultValue={status} aria-label="Filter status">
          <option value="">Semua status</option>
          <option value="SUBMITTED">Dikirim</option><option value="NEED_INFORMATION">Perlu informasi</option>
          <option value="TRIAGED">Ditriage</option><option value="ASSIGNED">Ditugaskan</option>
          <option value="IN_PROGRESS">Dikerjakan</option><option value="WAITING">Menunggu</option>
          <option value="RESOLVED">Menunggu verifikasi</option><option value="CLOSED">Ditutup</option>
        </select>
        <button className="button button-secondary" type="submit">Terapkan</button>
      </form>
      <div className="panel mt-4 overflow-hidden">
        {tickets.items.length === 0 ? <div className="p-10 text-center"><h2 className="font-semibold">Belum ada laporan</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Ubah filter atau buat laporan baru.</p></div> : (
          <ul className="divide-y divide-[var(--border)]">
            {tickets.items.map((ticket) => (
              <li key={String(ticket.id)}>
                <Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[9rem_1fr_auto] sm:items-center" href={`/app/tickets/${ticket.id}`}>
                  <div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{String(ticket.ticket_number)}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">{formatDate(ticket.submitted_at)}</p></div>
                  <div><h2 className="font-semibold">{String(ticket.title)}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String((ticket.location_snapshot as { room?: { name?: string } }).room?.name ?? "Lokasi")}</p></div>
                  <StatusBadge status={String(ticket.status)} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Pagination basePath="/app/tickets" params={{ q, status }} page={page.page} pageSize={page.page_size} total={tickets.total} shown={tickets.items.length} />
    </div>
  );
}
