import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TicketListItem } from "@/components/tickets/ticket-list";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { listTickets, parseTicketFilters } from "@/modules/tickets/list";

export const metadata: Metadata = { title: "Cari laporan" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const query = await searchParams;
  const filters = parseTicketFilters({ q: query.q });
  const page = pageFromParam(typeof query.page === "string" ? query.page : undefined);
  const result = filters.q ? await withActorTransaction(actor, async (tx) => {
    // A complete ticket number opens the ticket directly; RLS keeps other people's tickets out of reach.
    const exact = await tx<Array<{ id: string }>>`select id from app.tickets where upper(ticket_number) = upper(${filters.q}) limit 1`;
    return { exactId: exact[0]?.id, tickets: exact[0] ? null : await listTickets(tx, "ALL", filters, page) };
  }) : null;
  if (result?.exactId) redirect(`/app/tickets/${result.exactId}`);

  return <div>
    <p className="eyebrow">Pencarian</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{filters.q ? `Hasil untuk "${filters.q}"` : "Cari laporan"}</h1>
    <form action="/app/search" className="panel mt-6 flex flex-wrap gap-3 p-4" role="search">
      <label className="sr-only" htmlFor="search-page-q">Cari laporan</label>
      <input className="form-control min-w-0 flex-1" defaultValue={filters.q} id="search-page-q" maxLength={100} name="q" placeholder="Nomor laporan (misalnya SIPEKA-2026-000123) atau kata pada judul" type="search" />
      <button className="button button-primary" type="submit">Cari</button>
    </form>
    {result?.tickets ? <>
      <div className="panel mt-4 overflow-hidden">{result.tickets.items.length ? <ul className="divide-y divide-[var(--border)]">{result.tickets.items.map((ticket) => <TicketListItem key={ticket.id} ticket={ticket} />)}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Tidak ada laporan yang cocok</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Periksa ejaan nomor laporan atau coba kata lain dari judulnya.</p></div>}</div>
      <Pagination basePath="/app/search" params={{ q: filters.q }} page={page.page} pageSize={page.page_size} total={result.tickets.total} shown={result.tickets.items.length} />
    </> : <p className="mt-4 text-sm text-[var(--foreground-muted)]">Pencarian mencakup laporan fasilitas dan helpdesk yang dapat Anda akses.</p>}
  </div>;
}
