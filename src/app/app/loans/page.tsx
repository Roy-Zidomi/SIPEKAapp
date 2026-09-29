import Link from "next/link";

import { LoanStatusBadge } from "@/components/loans/loan-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { loanStatuses } from "@/modules/loans/domain";
import { listLoans } from "@/modules/loans/queries";

function formatDate(value: unknown) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(String(value)));
}

export default async function LoansPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const rawStatus = (await searchParams).status;
  const status = rawStatus && loanStatuses.includes(rawStatus as never) ? rawStatus : undefined;
  const loans = await withActorTransaction(actor, (tx) => listLoans(tx, status));
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Peminjaman alat</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "ADMIN" ? "Antrean peminjaman" : "Peminjaman Anda"}</h1><p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">{actor.role === "ADMIN" ? "Alokasikan aset serial, catat checkout, dan periksa kondisi pengembalian." : "Ajukan alat pembelajaran dan pantau proses persetujuan sampai pengembalian."}</p></div>{actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/loans/new">Ajukan peminjaman</Link> : null}</div>
    <form className="panel mt-6 flex flex-wrap items-end gap-3 p-4" method="get"><div className="min-w-56"><label className="form-label" htmlFor="loan-status-filter">Status</label><select className="form-control" defaultValue={status ?? ""} id="loan-status-filter" name="status"><option value="">Semua status</option>{loanStatuses.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></div><button className="button button-secondary" type="submit">Terapkan</button></form>
    <div className="panel mt-4 overflow-hidden">{loans.length ? <ul className="divide-y divide-[var(--border)]">{loans.map((loan) => <li key={String(loan.id)}><Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[11rem_1fr_auto] sm:items-center" href={`/app/loans/${loan.id}`}><div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{formatDate(loan.needed_from)}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">kembali {formatDate(loan.due_at)}</p></div><div><h2 className="font-semibold">{String(loan.item_summary)}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{actor.role === "ADMIN" ? `${String(loan.requester_name)} — ` : ""}{String(loan.purpose)}</p></div><LoanStatusBadge status={String(loan.status)} /></Link></li>)}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Belum ada peminjaman</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Permintaan yang sesuai filter akan tampil di sini.</p></div>}</div>
  </div>;
}
