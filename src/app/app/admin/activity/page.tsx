import type { Metadata } from "next";
import Link from "next/link";

import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { formatDateTime } from "@/lib/format/datetime";
import { pageFromParam } from "@/lib/http/pagination";
import { labelOf, roleLabels } from "@/lib/labels";
import {
  activityCategories, activityCategory, activityLabel, activityResourceHref, activityResourceLabel,
} from "@/modules/audit/catalog";
import { listActivity, parseActivityFilters } from "@/modules/audit/queries";

export const metadata: Metadata = { title: "Log aktivitas" };

type ActivitySearchParams = Record<string, string | string[] | undefined>;

export default async function ActivityLogPage({ searchParams }: { searchParams: Promise<ActivitySearchParams> }) {
  const actor = await requirePageActor(["ADMIN"]);
  const query = await searchParams;
  const filters = parseActivityFilters(query);
  const page = pageFromParam(Array.isArray(query.page) ? query.page[0] : query.page);
  const entries = await withActorTransaction(actor, (tx) => listActivity(tx, filters, page));
  const hasFilters = Boolean(filters.category || filters.from || filters.to || filters.q);

  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">Administrasi</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Log aktivitas</h1>
        <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Jejak setiap tindakan penting: siapa, kapan, dan apa yang berubah. Log tidak dapat diubah atau dihapus. Isi laporan tidak ditampilkan di sini.</p>
      </div>
      <Link className="button button-secondary" href="/app/exports#activity">Ekspor log (CSV)</Link>
    </div>

    <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[14rem_10rem_10rem_minmax(0,1fr)_auto] lg:items-end" method="get">
      <div><label className="form-label" htmlFor="activity-category">Kategori</label><select className="form-control" defaultValue={filters.category ?? ""} id="activity-category" name="category"><option value="">Semua kategori</option>{Object.entries(activityCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <div><label className="form-label" htmlFor="activity-from">Dari tanggal</label><input className="form-control" defaultValue={filters.from ?? ""} id="activity-from" name="from" type="date" /></div>
      <div><label className="form-label" htmlFor="activity-to">Sampai tanggal</label><input className="form-control" defaultValue={filters.to ?? ""} id="activity-to" name="to" type="date" /></div>
      <div><label className="form-label" htmlFor="activity-q">Pelaku</label><input className="form-control" defaultValue={filters.q ?? ""} id="activity-q" maxLength={100} name="q" placeholder="Nama, email, atau Sistem" type="search" /></div>
      <div className="flex gap-2"><button className="button button-secondary" type="submit">Terapkan</button>{hasFilters ? <Link className="button button-secondary" href="/app/admin/activity">Hapus filter</Link> : null}</div>
    </form>

    <div className="panel mt-4 overflow-hidden">
      {entries.items.length ? <ul className="divide-y divide-[var(--border)]">{entries.items.map((entry) => {
        const category = activityCategory(entry.action);
        const href = activityResourceHref(entry.resource_type, entry.resource_id);
        const details = entry.safe_changes && Object.keys(entry.safe_changes).length ? JSON.stringify(entry.safe_changes, null, 2) : null;
        return <li className="grid gap-2 p-4 lg:grid-cols-[11rem_14rem_minmax(0,1fr)]" key={entry.id}>
          <p className="text-sm font-semibold">{formatDateTime(entry.created_at)}</p>
          <p className="text-sm">{entry.actor_name ?? "Sistem"}<br /><span className="text-xs text-[var(--foreground-muted)]">{entry.actor_role ? labelOf(roleLabels, entry.actor_role) : "Proses otomatis"}</span></p>
          <div className="min-w-0">
            <p className="font-semibold">{activityLabel(entry.action)}{category ? <span className="status-chip ml-2 align-middle">{activityCategories[category]}</span> : null}</p>
            <p className="mt-1 text-sm text-[var(--foreground-muted)]">{activityResourceLabel(entry.resource_type)}{" "}{href ? <Link className="font-mono text-xs font-semibold text-[var(--accent-strong)]" href={href}>{entry.resource_id.slice(0, 8)}</Link> : <span className="font-mono text-xs">{entry.resource_id.length > 12 ? entry.resource_id.slice(0, 8) : entry.resource_id}</span>}</p>
            {details ? <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Rincian perubahan</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-[var(--radius-control)] bg-[var(--surface-muted)] p-3 text-xs">{details}</pre><p className="mt-1 font-mono text-[0.7rem] text-[var(--foreground-muted)]">request {entry.request_id}</p></details> : null}
          </div>
        </li>;
      })}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Tidak ada aktivitas</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">{hasFilters ? "Tidak ada aktivitas yang cocok dengan filter." : "Aktivitas akan tercatat di sini."}</p></div>}
    </div>
    <Pagination basePath="/app/admin/activity" page={page.page} pageSize={page.page_size} params={{ category: filters.category, from: filters.from, to: filters.to, q: filters.q }} shown={entries.items.length} total={entries.total} />
  </div>;
}
