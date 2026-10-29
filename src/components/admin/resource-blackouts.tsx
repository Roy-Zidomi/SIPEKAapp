"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { useConfirm } from "@/components/ui/confirm-dialog";
import { campusLocalToIso, formatDateTime } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";

export type BlackoutItem = { id: string; starts_at: string; ends_at: string; reason: string; created_by_name: string | null };

export function ResourceBlackouts({ resourceId, resourceName, blackouts, pastBlackouts }: {
  resourceId: string;
  resourceName: string;
  blackouts: BlackoutItem[];
  pastBlackouts: BlackoutItem[];
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const startsAt = campusLocalToIso(form.get("starts_at"));
    const endsAt = campusLocalToIso(form.get("ends_at"));
    const resolveConflicts = form.get("resolve_conflicts") === "on";
    setError(undefined);
    setNotice(undefined);
    if (!startsAt || !endsAt) {
      setError("Isi waktu mulai dan selesai penutupan.");
      return;
    }
    if (resolveConflicts && !(await confirm({
      title: `Tutup ${resourceName} dan batalkan booking yang bentrok?`,
      body: "Booking yang sudah disetujui akan dibatalkan dan permintaan yang menunggu akan ditolak. Setiap pemohon menerima pemberitahuan berisi alasan penutupan.",
      confirmLabel: "Tutup ruang",
      tone: "danger",
    }))) return;
    setPending(true);
    try {
      const result = await mutateApi<{ cancelled: number; rejected: number }>(`/api/v1/admin/bookable-resources/${resourceId}/blackouts`, {
        starts_at: startsAt,
        ends_at: endsAt,
        reason: form.get("reason"),
        resolve_conflicts: resolveConflicts,
      });
      const resolved = [
        result.cancelled ? `${result.cancelled} booking dibatalkan` : "",
        result.rejected ? `${result.rejected} permintaan ditolak` : "",
      ].filter(Boolean);
      setNotice(resolved.length
        ? `Penutupan disimpan. ${resolved.join(" dan ")}; pemohon sudah diberi tahu.`
        : "Penutupan disimpan. Jadwal ruang kini menampilkan rentang ini sebagai ditutup.");
      formElement.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Penutupan gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false);
    }
  }

  async function remove(blackout: BlackoutItem) {
    if (!(await confirm({
      title: "Hapus penutupan ini?",
      body: `Ruang dapat dipesan kembali pada ${formatDateTime(blackout.starts_at)} sampai ${formatDateTime(blackout.ends_at)}. Booking yang dibatalkan karena penutupan ini tidak dipulihkan.`,
      confirmLabel: "Hapus penutupan",
      tone: "danger",
    }))) return;
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await mutateApi(`/api/v1/admin/bookable-resources/${resourceId}/blackouts/${blackout.id}`, undefined, "DELETE");
      setNotice("Penutupan dihapus.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Penutupan gagal dihapus.");
    } finally {
      setPending(false);
    }
  }

  return <div className="grid gap-5">
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    {blackouts.length ? <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-control)] border border-[var(--border)]">
      {blackouts.map((blackout) => <li className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={blackout.id}>
        <div>
          <p className="font-semibold">{formatDateTime(blackout.starts_at)} – {formatDateTime(blackout.ends_at)}</p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">{blackout.reason}{blackout.created_by_name ? ` · oleh ${blackout.created_by_name}` : ""}</p>
        </div>
        <button className="button button-secondary button-compact" disabled={pending} onClick={() => void remove(blackout)} type="button">Hapus</button>
      </li>)}
    </ul> : <p className="text-sm text-[var(--foreground-muted)]">Tidak ada penutupan yang sedang berlaku atau dijadwalkan.</p>}

    <form className="grid gap-4 rounded-[var(--radius-control)] border border-[var(--border)] p-4" onSubmit={create}>
      <h3 className="font-semibold">Tutup ruang pada rentang waktu</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="form-label" htmlFor="blackout-start">Mulai</label><input className="form-control" id="blackout-start" name="starts_at" required type="datetime-local" /></div>
        <div><label className="form-label" htmlFor="blackout-end">Selesai</label><input className="form-control" id="blackout-end" name="ends_at" required type="datetime-local" /></div>
      </div>
      <div><label className="form-label" htmlFor="blackout-reason">Alasan (ditampilkan di jadwal ruang)</label><textarea className="form-control min-h-20" id="blackout-reason" maxLength={500} minLength={3} name="reason" required placeholder="Contoh: dipakai ujian akhir semester" /></div>
      <label className="flex items-start gap-2 text-sm"><input className="mt-1" name="resolve_conflicts" type="checkbox" /> <span>Batalkan booking yang bentrok pada rentang ini dan beri tahu pemohonnya</span></label>
      <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Tutup ruang"}</button>
    </form>

    {pastBlackouts.length ? <details><summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Penutupan yang sudah berakhir ({pastBlackouts.length})</summary><ul className="mt-3 grid gap-2 text-sm text-[var(--foreground-muted)]">{pastBlackouts.map((blackout) => <li key={blackout.id}>{formatDateTime(blackout.starts_at)} – {formatDateTime(blackout.ends_at)} · {blackout.reason}</li>)}</ul></details> : null}
    {confirmDialog}
  </div>;
}
