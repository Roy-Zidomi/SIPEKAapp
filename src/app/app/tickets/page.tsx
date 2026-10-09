import type { Metadata } from "next";
import Link from "next/link";

import { TicketFilterForm, TicketListItem } from "@/components/tickets/ticket-list";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { filterParams, listTickets, parseTicketFilters, ticketFilterOptions } from "@/modules/tickets/list";

export const metadata: Metadata = { title: "Laporan fasilitas" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const query = await searchParams;
  const filters = parseTicketFilters(query);
  const page = pageFromParam(typeof query.page === "string" ? query.page : undefined);
  const { tickets, options } = await withActorTransaction(actor, async (tx) => ({
    tickets: await listTickets(tx, "FACILITY", filters, page),
    options: await ticketFilterOptions(tx, "FACILITY"),
  }));
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Laporan fasilitas</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "REPORTER" ? "Laporan Anda" : actor.role === "TECHNICIAN" ? "Penugasan Anda" : "Antrean operasional"}</h1></div>
        {actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/tickets/new">Buat laporan</Link> : null}
      </div>
      <TicketFilterForm basePath="/app/tickets" buildings={options.buildings} categories={options.categories} filters={filters} searchLabel="Cari laporan" />
      <div className="panel mt-4 overflow-hidden">
        {tickets.items.length === 0 ? <div className="p-10 text-center"><h2 className="font-semibold">Belum ada laporan</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Ubah filter atau buat laporan baru.</p></div> : (
          <ul className="divide-y divide-[var(--border)]">{tickets.items.map((ticket) => <TicketListItem key={ticket.id} ticket={ticket} />)}</ul>
        )}
      </div>
      <Pagination basePath="/app/tickets" params={filterParams(filters)} page={page.page} pageSize={page.page_size} total={tickets.total} shown={tickets.items.length} />
    </div>
  );
}
