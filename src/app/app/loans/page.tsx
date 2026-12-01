import { Warning } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { LoanDeadlineBadge } from "@/components/loans/loan-deadline-badge";
import { LoanReminderMonitor } from "@/components/loans/loan-reminder-monitor";
import { LoanStatusBadge } from "@/components/loans/loan-status-badge";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { loanStatusLabels } from "@/lib/labels";
import { loanStatuses, type LoanStatus } from "@/modules/loans/domain";
import { listLoans, loanDeadlineSummary } from "@/modules/loans/queries";
import { loanReminderMonitoring } from "@/modules/loans/reminder-monitoring";
import {
  loanDeadlineStates,
  type LoanDeadlineState,
} from "@/modules/loans/reminder-policy";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Peminjaman alat" };

type LoanSearchParams = {
  status?: string | string[];
  deadline?: string | string[];
  page?: string | string[];
};

const deadlineFilterLabels: Record<LoanDeadlineState, string> = {
  NORMAL: "Aman, lebih dari 48 jam",
  DUE_SOON: "Jatuh tempo 48 jam",
  OVERDUE: "Terlambat",
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function normalizedDeadline(value: unknown): LoanDeadlineState | null {
  return typeof value === "string" && loanDeadlineStates.includes(value as LoanDeadlineState)
    ? value as LoanDeadlineState
    : null;
}

export default async function LoansPage({ searchParams }: { searchParams: Promise<LoanSearchParams> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const query = await searchParams;
  const rawStatus = firstValue(query.status);
  const rawDeadline = firstValue(query.deadline);
  const status = rawStatus && loanStatuses.includes(rawStatus as LoanStatus)
    ? rawStatus as LoanStatus
    : undefined;
  const deadline = rawDeadline && loanDeadlineStates.includes(rawDeadline as LoanDeadlineState)
    ? rawDeadline as LoanDeadlineState
    : undefined;
  const evaluatedAt = new Date();
  const page = pageFromParam(firstValue(query.page));
  const result = await withActorTransaction(actor, async (tx) => ({
    loans: await listLoans(tx, { status, deadline, evaluatedAt, page }),
    summary: actor.role === "ADMIN" ? await loanDeadlineSummary(tx, evaluatedAt) : null,
    monitoring: actor.role === "ADMIN" ? await loanReminderMonitoring(tx, evaluatedAt) : null,
  }));
  const hasFilters = Boolean(status || deadline);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Peminjaman alat</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">
            {actor.role === "ADMIN" ? "Pusat tindakan peminjaman" : "Peminjaman Anda"}
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">
            {actor.role === "ADMIN"
              ? "Prioritaskan pengembalian yang mendekati tenggat, lalu lanjutkan alokasi dan pemeriksaan aset."
              : "Ajukan alat pembelajaran dan pantau proses persetujuan sampai pengembalian."}
          </p>
        </div>
        {actor.role === "REPORTER" ? (
          <Link className="button button-primary" href="/app/loans/new">Ajukan peminjaman</Link>
        ) : null}
      </div>

      {result.summary ? (
        <section className="panel mt-6 overflow-hidden" aria-labelledby="loan-deadline-summary">
          <div className="border-b border-[var(--border)] p-4 sm:px-5">
            <h2 className="card-title" id="loan-deadline-summary"><Warning aria-hidden="true" className="card-title-icon" size={18} />Perlu perhatian</h2>
            <p className="mt-1 text-sm text-[var(--foreground-muted)]">
              Tenggat dihitung langsung dari peminjaman yang masih berstatus sedang dipinjam.
            </p>
          </div>
          <div className="grid gap-px bg-[var(--border)] sm:grid-cols-2">
            <Link className="bg-[var(--warning-soft)] p-5 transition-opacity hover:opacity-90" href="/app/loans?deadline=DUE_SOON">
              <p className="metric-label text-[var(--warning)]">Jatuh tempo 48 jam</p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{result.summary.dueSoon}</p>
              <p className="mt-1 text-sm text-[var(--warning-text)]">Siapkan pengingat pengembalian.</p>
            </Link>
            <Link className="bg-[var(--danger-soft)] p-5 transition-opacity hover:opacity-90" href="/app/loans?deadline=OVERDUE">
              <p className="metric-label text-[var(--danger)]">Terlambat</p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{result.summary.overdue}</p>
              <p className="mt-1 text-sm text-[var(--danger-text)]">Tindak lanjuti pengembalian hari ini.</p>
            </Link>
          </div>
        </section>
      ) : null}

      <form className="panel mt-6 grid gap-4 p-4" method="get">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,16rem)_minmax(12rem,16rem)_auto] lg:items-end">
          <div>
            <label className="form-label" htmlFor="loan-status-filter">Status proses</label>
            <select className="form-control" defaultValue={status ?? ""} id="loan-status-filter" name="status">
              <option value="">Semua status</option>
              {loanStatuses.map((item) => <option key={item} value={item}>{loanStatusLabels[item]}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor="loan-deadline-filter">Kondisi tenggat</label>
            <select className="form-control" defaultValue={deadline ?? ""} id="loan-deadline-filter" name="deadline">
              <option value="">Semua tenggat</option>
              {loanDeadlineStates.map((item) => (
                <option key={item} value={item}>{deadlineFilterLabels[item]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="button button-secondary" type="submit">Terapkan</button>
            {hasFilters ? <Link className="button button-secondary" href="/app/loans">Hapus filter</Link> : null}
          </div>
        </div>
        <p className="text-xs text-[var(--foreground-muted)]">
          Filter tenggat hanya berlaku pada peminjaman yang sedang dipinjam.
        </p>
      </form>

      <div className="panel mt-4 overflow-hidden">
        {result.loans.items.length ? (
          <ul className="divide-y divide-[var(--border)]">
            {result.loans.items.map((loan) => {
              const deadlineState = normalizedDeadline(loan.deadline_state);
              return (
                <li key={String(loan.id)}>
                  <Link
                    className="grid gap-3 p-4 transition-colors hover:bg-[var(--surface-muted)] sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-center"
                    href={`/app/loans/${loan.id}`}
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{formatDateTime(loan.needed_from)}</p>
                      <p className="mt-1 text-xs text-[var(--foreground-muted)]">Kembali {formatDateTime(loan.due_at)}</p>
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-semibold">{String(loan.item_summary)}</h2>
                      <p className="mt-1 text-sm text-[var(--foreground-muted)]">
                        {actor.role === "ADMIN" ? `${String(loan.requester_name)}: ` : ""}{String(loan.purpose)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:max-w-48 sm:justify-end">
                      <LoanDeadlineBadge state={deadlineState} />
                      {loan.status === "ON_LOAN" && loan.return_reported ? <span className="badge badge-info">Dilaporkan selesai</span> : null}
                      <LoanStatusBadge status={String(loan.status)} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-10 text-center">
            <h2 className="font-semibold">Tidak ada peminjaman yang sesuai</h2>
            <p className="mt-2 text-sm text-[var(--foreground-muted)]">
              Ubah filter atau ajukan peminjaman baru bila diperlukan.
            </p>
          </div>
        )}
      </div>
      <Pagination basePath="/app/loans" params={{ status, deadline }} page={page.page} pageSize={page.page_size} total={result.loans.total} shown={result.loans.items.length} />
      {result.monitoring ? <LoanReminderMonitor data={result.monitoring} /> : null}
    </div>
  );
}
