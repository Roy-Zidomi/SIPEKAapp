"use client";

import { Lightning } from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { LoanReturnReportForm } from "@/components/loans/loan-return-report-form";
import { useConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";
import { mutateApi } from "@/lib/http/client";
import { assetConditionLabels, labelOf } from "@/lib/labels";

type Asset = { id: string; asset_code: string; name: string; condition: string; equipment_type_name: string; room_name: string; building_name: string };
type Allocation = { asset_id: string; asset_code: string; asset_name: string; equipment_type_name: string };

export function LoanActions({
  loanId,
  role,
  status,
  version,
  availableAssets,
  allocations,
  returnReported = false,
}: {
  loanId: string;
  role: string;
  status: string;
  version: number;
  availableAssets: Asset[];
  allocations: Allocation[];
  /** The requester already sent their "done" report with photos. */
  returnReported?: boolean;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function run(question: ConfirmOptions, path: string, body: object, success: string) {
    if (!(await confirm(question))) return;
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await mutateApi(path, body);
      setNotice(success);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tindakan peminjaman gagal.");
    } finally {
      setPending(false);
    }
  }

  const canCancel = ["PENDING_APPROVAL", "APPROVED"].includes(status);
  if (!["PENDING_APPROVAL", "APPROVED", "ON_LOAN"].includes(status)) {
    // The last action ended the loan; keep its confirmation in view.
    return notice ? <p className="alert alert-info" role="status">{notice}</p> : null;
  }

  return <section className="panel p-5">
    <h2 className="card-title text-lg"><Lightning aria-hidden="true" className="card-title-icon" size={20} />Tindakan peminjaman</h2>
    {error ? <p className="alert alert-error mt-4" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info mt-4" role="status">{notice}</p> : null}
    <div className="mt-4 grid gap-5">
      {role === "ADMIN" && status === "PENDING_APPROVAL" ? <>
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void run(
            { title: "Setujui dan alokasikan aset?", body: "Aset terpilih dicadangkan untuk pemohon sampai diserahkan.", confirmLabel: "Setujui" },
            `/api/v1/loans/${loanId}/decisions`, { decision: "APPROVE", expected_version: version, asset_ids: form.getAll("asset_ids"), reason: form.get("reason") || null },
            "Peminjaman disetujui dan aset dialokasikan.",
          );
        }}>
          <fieldset><legend className="font-semibold">Pilih aset sesuai jumlah permintaan</legend><div className="mt-3 grid gap-2">{availableAssets.map((asset) => <label className="rounded-[var(--radius-control)] border border-[var(--border)] p-3 text-sm" key={asset.id}><span className="flex gap-3"><input name="asset_ids" type="checkbox" value={asset.id} /><span><strong>{asset.asset_code} — {asset.name}</strong><span className="mt-1 block text-[var(--foreground-muted)]">{asset.equipment_type_name}, {asset.building_name} / {asset.room_name}, kondisi {labelOf(assetConditionLabels, asset.condition).toLowerCase()}</span></span></span></label>)}</div></fieldset>
          <div><label className="form-label" htmlFor="loan-approval-note">Catatan persetujuan (opsional)</label><textarea className="form-control min-h-20" id="loan-approval-note" name="reason" /></div>
          <button className="button button-primary" disabled={pending} type="submit">Setujui dan alokasikan</button>
        </form>
        <form className="grid gap-2 border-t border-[var(--border)] pt-4" onSubmit={(event) => {
          event.preventDefault();
          const reason = new FormData(event.currentTarget).get("reason");
          void run(
            { title: "Tolak permintaan ini?", body: "Penolakan bersifat final dan alasannya dikirim kepada pemohon.", confirmLabel: "Tolak", tone: "danger" },
            `/api/v1/loans/${loanId}/decisions`, { decision: "REJECT", expected_version: version, reason },
            "Permintaan peminjaman ditolak.",
          );
        }}><label className="form-label" htmlFor="loan-reject-reason">Alasan penolakan</label><textarea className="form-control min-h-20" id="loan-reject-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Tolak permintaan</button></form>
      </> : null}
      {role === "ADMIN" && status === "APPROVED" ? <button className="button button-primary" disabled={pending} type="button" onClick={() => void run(
        { title: "Serahkan alat sekarang?", body: "Pastikan seluruh aset sudah diterima pemohon. Tenggat pengembalian mulai dipantau.", confirmLabel: "Serahkan" },
        `/api/v1/loans/${loanId}/checkout`, { expected_version: version }, "Alat tercatat telah diserahkan.",
      )}>Serahkan alat</button> : null}
      {role === "REPORTER" && status === "ON_LOAN" ? (returnReported
        ? <p className="alert alert-info">Laporan selesai sudah terkirim. Serahkan alat ke petugas; peminjaman selesai setelah Admin mencatat kondisi pengembalian.</p>
        : <LoanReturnReportForm loanId={loanId} />) : null}
      {role === "ADMIN" && status === "ON_LOAN" && returnReported ? <p className="alert alert-info">Pemohon sudah melaporkan selesai meminjam. Periksa foto buktinya, terima alatnya, lalu catat kondisinya di bawah.</p> : null}
      {role === "ADMIN" && status === "ON_LOAN" ? <form className="grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(
          { title: "Catat pengembalian?", body: "Kondisi yang dicatat bersifat final. Aset rusak otomatis dibuatkan laporan perbaikan.", confirmLabel: "Catat pengembalian" },
          `/api/v1/loans/${loanId}/return`,
          {
            expected_version: version,
            assets: allocations.map((asset) => ({ asset_id: asset.asset_id, condition: form.get(`condition_${asset.asset_id}`), notes: form.get(`notes_${asset.asset_id}`) || null })),
          },
          "Pengembalian tercatat.",
        );
      }}><fieldset><legend className="font-semibold">Catat kondisi pengembalian</legend><div className="mt-3 grid gap-3">{allocations.map((asset) => <div className="rounded-[var(--radius-control)] border border-[var(--border)] p-3" key={asset.asset_id}><strong>{asset.asset_code} — {asset.asset_name}</strong><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><label className="form-label" htmlFor={`return-condition-${asset.asset_id}`}>Kondisi</label><select className="form-control" id={`return-condition-${asset.asset_id}`} name={`condition_${asset.asset_id}`}><option value="EXCELLENT">Sangat baik</option><option value="GOOD">Baik</option><option value="FAIR">Cukup</option><option value="DAMAGED">Rusak</option></select></div><div><label className="form-label" htmlFor={`return-notes-${asset.asset_id}`}>Catatan</label><input className="form-control" id={`return-notes-${asset.asset_id}`} name={`notes_${asset.asset_id}`} /></div></div></div>)}</div></fieldset><button className="button button-primary" disabled={pending} type="submit">Selesaikan pengembalian</button></form> : null}
      {canCancel ? <form className="grid gap-2 border-t border-[var(--border)] pt-4" onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get("reason");
        void run(
          { title: "Batalkan peminjaman ini?", body: "Pembatalan bersifat final dan aset yang dicadangkan akan dilepas.", confirmLabel: "Batalkan peminjaman", tone: "danger" },
          `/api/v1/loans/${loanId}/cancel`, { expected_version: version, reason }, "Peminjaman dibatalkan.",
        );
      }}><label className="form-label" htmlFor="loan-cancel-reason">Alasan pembatalan</label><textarea className="form-control min-h-20" id="loan-cancel-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Batalkan peminjaman</button></form> : null}
    </div>
    {confirmDialog}
  </section>;
}
