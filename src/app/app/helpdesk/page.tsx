import type { Metadata } from "next";
import Link from "next/link";

import { StatusBadge } from "@/components/tickets/status-badge";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { listHelpdeskTickets } from "@/modules/helpdesk/queries";
import { formatDate } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Helpdesk" };

export default async function HelpdeskPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const query = await searchParams;
  const q = (query.q ?? "").trim().slice(0, 100);
  const status = (query.status ?? "").trim().slice(0, 24);
  const page = pageFromParam(query.page);
  const tickets = await withActorTransaction(actor, (tx) => listHelpdeskTickets(tx, { q, status, page }));
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Helpdesk pembelajaran &amp; teknologi</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "REPORTER" ? "Permintaan bantuan Anda" : actor.role === "TECHNICIAN" ? "Penugasan helpdesk Anda" : "Antrean helpdesk"}</h1><p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Tangani kendala akun, jaringan, LMS, software laboratorium, dan perangkat pembelajaran melalui satu alur yang dapat dilacak.</p></div>{actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/helpdesk/new">Minta bantuan</Link> : null}</div>
    <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_13rem_auto]" method="get"><input className="form-control" defaultValue={q} name="q" aria-label="Cari helpdesk" placeholder="Cari nomor atau judul" /><select className="form-control" defaultValue={status} name="status" aria-label="Filter status"><option value="">Semua status</option><option value="SUBMITTED">Dikirim</option><option value="NEED_INFORMATION">Perlu informasi</option><option value="TRIAGED">Ditriage</option><option value="ASSIGNED">Ditugaskan</option><option value="IN_PROGRESS">Dikerjakan</option><option value="WAITING">Menunggu</option><option value="RESOLVED">Menunggu verifikasi</option><option value="CLOSED">Ditutup</option></select><button className="button button-secondary" type="submit">Terapkan</button></form>
    <div className="panel mt-4 overflow-hidden">{tickets.items.length ? <ul className="divide-y divide-[var(--border)]">{tickets.items.map((ticket) => <li key={String(ticket.id)}><Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[9rem_1fr_auto] sm:items-center" href={`/app/tickets/${ticket.id}`}><div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{String(ticket.ticket_number)}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">{formatDate(ticket.submitted_at)}</p></div><div><h2 className="font-semibold">{String(ticket.title)}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(ticket.service_domain_name)} · {String(ticket.category_name)}</p></div><StatusBadge status={String(ticket.status)} /></Link></li>)}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Belum ada permintaan helpdesk</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Permintaan yang sesuai filter akan tampil di sini.</p></div>}</div>
    <Pagination basePath="/app/helpdesk" params={{ q, status }} page={page.page} pageSize={page.page_size} total={tickets.total} shown={tickets.items.length} />
  </div>;
}
