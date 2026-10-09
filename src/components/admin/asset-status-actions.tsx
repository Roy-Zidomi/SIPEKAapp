"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { useConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";
import { mutateApi } from "@/lib/http/client";

type Action =
  | { action: "MARK_AVAILABLE"; condition: string; reason: string }
  | { action: "SEND_TO_MAINTENANCE"; reason: string }
  | { action: "RETIRE"; reason: string };

export function AssetStatusActions({ assetId, assetCode, status }: { assetId: string; assetCode: string; status: string }) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [condition, setCondition] = useState("GOOD");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function run(question: ConfirmOptions, body: Action) {
    if (!(await confirm(question))) return;
    setPending(true);
    setError(undefined);
    try {
      await mutateApi(`/api/v1/admin/equipment-assets/${assetId}/status`, body);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Status aset gagal diubah.");
    } finally {
      setPending(false);
    }
  }

  const retire = () => run({
    title: `Hapuskan ${assetCode}?`,
    body: "Aset tidak lagi dapat dipinjam dan tidak dapat diaktifkan kembali dari panel ini. Riwayat peminjamannya tetap tersimpan.",
    confirmLabel: "Hapuskan aset",
    tone: "danger",
  }, { action: "RETIRE", reason: "Aset dihapuskan melalui panel admin" });

  if (status !== "AVAILABLE" && status !== "MAINTENANCE") return null;

  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">
      {status === "MAINTENANCE" ? <>
        <label className="sr-only" htmlFor={`asset-condition-${assetId}`}>Kondisi setelah diperiksa</label>
        <select className="form-control control-compact w-auto" disabled={pending} id={`asset-condition-${assetId}`} onChange={(event) => setCondition(event.target.value)} value={condition}>
          <option value="EXCELLENT">Sangat baik</option>
          <option value="GOOD">Baik</option>
          <option value="FAIR">Cukup</option>
        </select>
        <button className="button button-primary button-compact" disabled={pending} type="button" onClick={() => void run({
          title: `Kembalikan ${assetCode} ke daftar tersedia?`,
          body: "Pastikan aset sudah diperiksa dan berfungsi. Aset akan langsung dapat dialokasikan untuk peminjaman baru.",
          confirmLabel: "Tandai tersedia",
        }, { action: "MARK_AVAILABLE", condition, reason: "Selesai perawatan dan diperiksa Admin" })}>Siap dipinjam</button>
      </> : <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => void run({
        title: `Kirim ${assetCode} ke perawatan?`,
        body: "Aset tidak dapat dipinjam sampai Anda menandainya tersedia kembali.",
        confirmLabel: "Kirim ke perawatan",
      }, { action: "SEND_TO_MAINTENANCE", reason: "Dikirim ke perawatan melalui panel admin" })}>Kirim ke perawatan</button>}
      <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => void retire()}>Hapuskan</button>
    </div>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {confirmDialog}
  </div>;
}
