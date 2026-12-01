import { Camera, ClockCounterClockwise, Package, Toolbox } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { LoanActions } from "@/components/loans/loan-actions";
import { LoanDeadlineBadge } from "@/components/loans/loan-deadline-badge";
import { LoanStatusBadge } from "@/components/loans/loan-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { assetConditionLabels, labelOf, loanEventLabels } from "@/lib/labels";
import { loanDetail } from "@/modules/loans/queries";
import { loanDeadlineState } from "@/modules/loans/reminder-policy";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Detail peminjaman" };

export default async function LoanDetailPage({ params, searchParams }: { params: Promise<{ loanId: string }>; searchParams: Promise<{ created?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const { created } = await searchParams;
  const parsed = z.uuid().safeParse((await params).loanId);
  if (!parsed.success) notFound();

  const result = await withActorTransaction(actor, (tx) => loanDetail(tx, parsed.data)).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  const loan = result.loan;
  const deadlineState = loanDeadlineState(
    String(loan.status),
    new Date(String(loan.due_at)),
    new Date(),
  );

  return (
    <div>
      <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/loans">
        Kembali ke daftar
      </Link>
      {created ? <p className="alert alert-info mt-5" role="status">Permintaan peminjaman berhasil diajukan dan menunggu keputusan Admin.</p> : null}
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid gap-6">
          <section className="panel p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Peminjaman alat</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{String(loan.purpose)}</h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <LoanDeadlineBadge state={deadlineState} />
                <LoanStatusBadge status={String(loan.status)} />
              </div>
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--foreground-muted)]">Pemohon</dt>
                <dd className="mt-1 font-medium">{String(loan.requester_name)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--foreground-muted)]">Periode</dt>
                <dd className="mt-1 font-medium">{formatDateTime(loan.needed_from)} sampai {formatDateTime(loan.due_at)}</dd>
              </div>
            </dl>
          </section>

          <section className="panel overflow-hidden">
            <div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><Package aria-hidden="true" className="card-title-icon" size={20} />Alat diminta</h2></div>
            <ul className="divide-y divide-[var(--border)]">
              {result.items.map((item) => (
                <li className="flex items-center justify-between gap-4 p-4" key={String(item.id)}>
                  <div>
                    <strong>{String(item.name)}</strong>
                    <p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{String(item.code)}</p>
                  </div>
                  <span className="status-chip">{String(item.quantity)} unit</span>
                </li>
              ))}
            </ul>
          </section>

          {result.allocations.length ? (
            <section className="panel overflow-hidden">
              <div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><Toolbox aria-hidden="true" className="card-title-icon" size={20} />Aset dialokasikan</h2></div>
              <ul className="divide-y divide-[var(--border)]">
                {result.allocations.map((item) => (
                  <li className="p-4" key={String(item.id)}>
                    <strong>{String(item.asset_code)}: {String(item.asset_name)}</strong>
                    <p className="mt-1 text-sm text-[var(--foreground-muted)]">
                      {String(item.equipment_type_name)}, {String(item.building_name)} / {String(item.room_name)}, kondisi {labelOf(assetConditionLabels, item.current_condition).toLowerCase()}
                    </p>
                    {item.return_condition ? (
                      <p className="mt-2 text-sm">
                        Dikembalikan: {labelOf(assetConditionLabels, item.return_condition)}
                        {item.return_notes ? `. Catatan: ${String(item.return_notes)}` : ""}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {result.returnReport ? (
            <section className="panel p-5 sm:p-6">
              <h2 className="card-title text-xl"><Camera aria-hidden="true" className="card-title-icon" size={20} />Laporan selesai dari pemohon</h2>
              <p className="mt-2 text-sm text-[var(--foreground-muted)]">{formatDateTime(result.returnReport.reported_at)}, {String(result.returnReport.reported_by_name)}</p>
              <p className="mt-3 whitespace-pre-wrap leading-7">{String(result.returnReport.notes)}</p>
              {result.returnPhotos.length ? (
                <ul aria-label="Foto bukti pengembalian" className="mt-4 grid max-w-md grid-cols-3 gap-2">
                  {result.returnPhotos.map((photo, index) => {
                    const href = `/api/v1/attachments/${String(photo.id)}/view`;
                    return (
                      <li key={String(photo.id)}>
                        <a className="group block" href={href} rel="noopener" target="_blank" title="Buka ukuran penuh">
                          {/* Private storage behind a short-lived redirect, so not next/image. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img alt={`Foto bukti pengembalian ${index + 1}`} className="aspect-square w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-muted)] object-cover transition-opacity group-hover:opacity-90" loading="lazy" src={href} />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          ) : null}

          <section className="panel overflow-hidden">
            <div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><ClockCounterClockwise aria-hidden="true" className="card-title-icon" size={20} />Riwayat</h2></div>
            <ol className="divide-y divide-[var(--border)]">
              {result.events.map((event) => (
                <li className="p-4" key={String(event.id)}>
                  <strong>{labelOf(loanEventLabels, event.event_type)}</strong>
                  <p className="mt-1 text-sm text-[var(--foreground-muted)]">
                    {formatDateTime(event.created_at)}, {String(event.actor_name ?? "Sistem")}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {result.issues.map((issue) => (
            <Link
              className="panel block p-5 transition-colors hover:bg-[var(--surface-muted)]"
              href={`/app/tickets/${issue.ticket_id}`}
              key={String(issue.ticket_id)}
            >
              <p className="eyebrow">Laporan kerusakan terkait</p>
              <strong className="mt-2 block">{String(issue.ticket_number)}: {String(issue.title)}</strong>
            </Link>
          ))}
        </div>
        <div>
          <LoanActions
            allocations={result.allocations as never}
            availableAssets={result.availableAssets as never}
            loanId={String(loan.id)}
            returnReported={Boolean(result.returnReport)}
            role={actor.role}
            status={String(loan.status)}
            version={Number(loan.version)}
          />
        </div>
      </div>
    </div>
  );
}
