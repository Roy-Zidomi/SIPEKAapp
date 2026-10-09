import type { Metadata } from "next";
import Link from "next/link";

import { TicketFilterForm, TicketListItem } from "@/components/tickets/ticket-list";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { filterParams, listTickets, parseTicketFilters, ticketFilterOptions } from "@/modules/tickets/list";

export const metadata: Metadata = { title: "Helpdesk" };

export default async function HelpdeskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const query = await searchParams;
  const filters = parseTicketFilters(query);
  const page = pageFromParam(typeof query.page === "string" ? query.page : undefined);
  const { tickets, options } = await withActorTransaction(actor, async (tx) => ({
    tickets: await listTickets(tx, "HELPDESK", filters, page),
    options: await ticketFilterOptions(tx, "HELPDESK"),
  }));
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Helpdesk pembelajaran &amp; teknologi</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "REPORTER" ? "Permintaan bantuan Anda" : actor.role === "TECHNICIAN" ? "Penugasan helpdesk Anda" : "Antrean helpdesk"}</h1><p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Tangani kendala akun, jaringan, LMS, software laboratorium, dan perangkat pembelajaran melalui satu alur yang dapat dilacak.</p></div>{actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/helpdesk/new">Minta bantuan</Link> : null}</div>
    <TicketFilterForm basePath="/app/helpdesk" buildings={options.buildings} categories={options.categories} filters={filters} searchLabel="Cari helpdesk" />
    <div className="panel mt-4 overflow-hidden">{tickets.items.length ? <ul className="divide-y divide-[var(--border)]">{tickets.items.map((ticket) => <TicketListItem key={ticket.id} ticket={ticket} />)}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Belum ada permintaan helpdesk</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Permintaan yang sesuai filter akan tampil di sini.</p></div>}</div>
    <Pagination basePath="/app/helpdesk" params={filterParams(filters)} page={page.page} pageSize={page.page_size} total={tickets.total} shown={tickets.items.length} />
  </div>;
}
