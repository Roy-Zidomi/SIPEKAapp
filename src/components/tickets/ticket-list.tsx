import Link from "next/link";
import type { ReactNode } from "react";

import { StatusBadge } from "@/components/tickets/status-badge";
import { formatDate } from "@/lib/format/datetime";
import { labelOf, priorityLabels, ticketStatusLabels } from "@/lib/labels";
import { advancedFilterCount, openTicketStatuses, type TicketFilters, type TicketListRow } from "@/modules/tickets/list";
import { targetState, targetStateBadges, targetStateLabels } from "@/modules/tickets/targets";

type Option = { id: string; name: string };

/** Search, status and the advanced filters of a ticket list, as a GET form so filtered lists can be bookmarked. */
export function TicketFilterForm({ basePath, filters, categories, buildings, searchLabel }: {
  basePath: string;
  filters: TicketFilters;
  categories: Option[];
  buildings: Option[];
  searchLabel: string;
}) {
  const advanced = advancedFilterCount(filters);
  return <form action={basePath} className="panel mt-6 grid gap-3 p-4" method="get">
    <div className="grid gap-3 sm:grid-cols-[1fr_13rem_auto]">
      <input aria-label={searchLabel} className="form-control" defaultValue={filters.q} name="q" placeholder="Cari nomor atau judul" type="search" />
      <select aria-label="Filter status" className="form-control" defaultValue={filters.status ?? ""} name="status">
        <option value="">Semua status</option>
        {[...openTicketStatuses, "CLOSED", "REJECTED", "CANCELLED"].map((status) => <option key={status} value={status}>{labelOf(ticketStatusLabels, status)}</option>)}
      </select>
      <button className="button button-secondary" type="submit">Terapkan</button>
    </div>
    <details open={advanced > 0}>
      <summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Filter lanjutan{advanced ? ` (${advanced} aktif)` : ""}</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className="form-label" htmlFor={`${basePath}-priority`}>Prioritas</label><select className="form-control" defaultValue={filters.priority ?? ""} id={`${basePath}-priority`} name="priority"><option value="">Semua prioritas</option>{["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((priority) => <option key={priority} value={priority}>{labelOf(priorityLabels, priority)}</option>)}</select></div>
        <div><label className="form-label" htmlFor={`${basePath}-category`}>Kategori</label><select className="form-control" defaultValue={filters.category ?? ""} id={`${basePath}-category`} name="category"><option value="">Semua kategori</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div><label className="form-label" htmlFor={`${basePath}-building`}>Gedung</label><select className="form-control" defaultValue={filters.building ?? ""} id={`${basePath}-building`} name="building"><option value="">Semua gedung</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div><label className="form-label" htmlFor={`${basePath}-target`}>Target waktu</label><select className="form-control" defaultValue={filters.target ?? ""} id={`${basePath}-target`} name="target"><option value="">Semua</option><option value="DUE_SOON">Mendekati batas</option><option value="OVERDUE">Melewati target</option></select></div>
        <div><label className="form-label" htmlFor={`${basePath}-from`}>Dikirim sejak</label><input className="form-control" defaultValue={filters.from ?? ""} id={`${basePath}-from`} name="from" type="date" /></div>
        <div><label className="form-label" htmlFor={`${basePath}-to`}>Sampai</label><input className="form-control" defaultValue={filters.to ?? ""} id={`${basePath}-to`} name="to" type="date" /></div>
        <div><label className="form-label" htmlFor={`${basePath}-sort`}>Urutkan</label><select className="form-control" defaultValue={filters.sort} id={`${basePath}-sort`} name="sort"><option value="newest">Terbaru dikirim</option><option value="target">Target paling dekat</option></select></div>
        <div className="flex items-end"><a className="button button-secondary w-full" href={basePath}>Hapus filter</a></div>
      </div>
    </details>
  </form>;
}

export function TicketListItem({ ticket, extra }: { ticket: TicketListRow; extra?: ReactNode }) {
  const state = targetState({ status: ticket.status, submittedAt: ticket.submitted_at, targetAt: ticket.target_at, closedAt: ticket.closed_at });
  const location = ticket.location_snapshot?.room?.name;
  const context = ticket.service_domain_code === "FACILITY"
    ? [location ?? "Lokasi", ticket.category_name].filter(Boolean).join(" · ")
    : [ticket.service_domain_name, ticket.category_name, location].filter(Boolean).join(" · ");
  return <li>
    <Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[10rem_1fr_auto] sm:items-center" href={`/app/tickets/${ticket.id}`}>
      <div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{ticket.ticket_number}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">{formatDate(ticket.submitted_at)}</p></div>
      <div className="min-w-0">
        <h2 className="font-semibold">{ticket.title}</h2>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">{context}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {ticket.priority ? <span className="badge badge-info">Prioritas {labelOf(priorityLabels, ticket.priority).toLowerCase()}</span> : null}
          {state === "OVERDUE" || state === "DUE_SOON" ? <span className={`badge ${targetStateBadges[state]}`}>{targetStateLabels[state]}</span> : null}
          {ticket.follower_count ? <span className="badge badge-warning">{ticket.follower_count + 1} orang terdampak</span> : null}
          {extra}
        </div>
      </div>
      <StatusBadge status={ticket.status} />
    </Link>
  </li>;
}
