"use client";

import { Lightning } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { useConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";
import { mutateApi } from "@/lib/http/client";

export function BookingActions({ bookingId, role, status, version, roomId }: { bookingId: string; role: string; status: string; version: number; roomId?: string }) {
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
      setError(caught instanceof Error ? caught.message : "Tindakan booking gagal.");
    } finally {
      setPending(false);
    }
  }

  function withReason(event: FormEvent<HTMLFormElement>, action: (value: string) => Promise<void>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("reason") ?? "");
    void action(value);
  }

  const terminal = ["REJECTED", "CANCELLED", "COMPLETED", "NO_SHOW", "EXPIRED"].includes(status);
  // The last action ended the booking; keep its confirmation in view.
  if (terminal) return notice ? <p className="alert alert-info" role="status">{notice}</p> : null;

  return <section className="panel p-5">
    <h2 className="card-title text-lg"><Lightning aria-hidden="true" className="card-title-icon" size={20} />Tindakan booking</h2>
    {error ? <p className="alert alert-error mt-4" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info mt-4" role="status">{notice}</p> : null}
    <div className="mt-4 grid gap-4">
      {role === "ADMIN" && status === "PENDING_APPROVAL" ? <>
        <button className="button button-primary" disabled={pending} type="button" onClick={() => void run(
          { title: "Setujui booking ini?", body: "Slot akan dikunci untuk pemohon dan tidak dapat dipesan pihak lain.", confirmLabel: "Setujui" },
          `/api/v1/bookings/${bookingId}/decisions`, { decision: "APPROVE", expected_version: version }, "Booking disetujui.",
        )}>Setujui booking</button>
        <form className="grid gap-2" onSubmit={(event) => withReason(event, (value) => run(
          { title: "Tolak booking ini?", body: "Penolakan bersifat final dan alasannya dikirim kepada pemohon.", confirmLabel: "Tolak", tone: "danger" },
          `/api/v1/bookings/${bookingId}/decisions`, { decision: "REJECT", reason: value, expected_version: version }, "Booking ditolak.",
        ))}><label className="form-label" htmlFor="booking-reject-reason">Alasan penolakan</label><textarea className="form-control min-h-20" id="booking-reject-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Tolak booking</button></form>
      </> : null}
      {role === "REPORTER" && status === "APPROVED" ? <button className="button button-primary" disabled={pending} type="button" onClick={() => void run(
        { title: "Check-in sekarang?", body: "Check-in menandakan Anda sudah berada di ruangan dan mulai menggunakannya.", confirmLabel: "Check-in" },
        `/api/v1/bookings/${bookingId}/check-in`, { expected_version: version }, "Check-in tercatat.",
      )}>Check-in</button> : null}
      {role === "REPORTER" && status === "CHECKED_IN" ? <form aria-label="Selesai menggunakan ruang" className="grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(
          { title: "Checkout dari ruang ini?", body: "Booking dicatat selesai dan Admin diberi tahu. Ruang dapat dipakai pemesan berikutnya.", confirmLabel: "Checkout" },
          `/api/v1/bookings/${bookingId}/check-out`,
          {
            expected_version: version,
            room_tidy: form.get("room_tidy") === "on",
            devices_off: form.get("devices_off") === "on",
            nothing_left: form.get("nothing_left") === "on",
            notes: form.get("notes") || null,
          },
          "Checkout tercatat. Terima kasih sudah merapikan ruang.",
        );
      }}>
        <div>
          <h3 className="font-semibold">Selesai menggunakan ruang</h3>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">Sebelum meninggalkan ruang, pastikan semuanya sudah beres lalu lakukan checkout.</p>
        </div>
        <fieldset className="grid gap-2">
          <legend className="sr-only">Konfirmasi kondisi ruang</legend>
          <label className="flex items-start gap-3 text-sm"><input className="mt-1 size-4" name="room_tidy" required type="checkbox" /><span>Ruang sudah dirapikan, kursi dan meja dikembalikan</span></label>
          <label className="flex items-start gap-3 text-sm"><input className="mt-1 size-4" name="devices_off" required type="checkbox" /><span>Lampu, AC, proyektor, dan perangkat lain sudah dimatikan</span></label>
          <label className="flex items-start gap-3 text-sm"><input className="mt-1 size-4" name="nothing_left" required type="checkbox" /><span>Tidak ada barang yang tertinggal</span></label>
        </fieldset>
        <div>
          <label className="form-label" htmlFor="booking-checkout-notes">Catatan kondisi ruang (opsional)</label>
          <textarea className="form-control min-h-20" id="booking-checkout-notes" maxLength={1000} name="notes" placeholder="Contoh: spidol papan tulis habis" />
        </div>
        {roomId ? <p className="text-sm text-[var(--foreground-muted)]">Ada fasilitas yang rusak? <Link className="font-semibold text-[var(--accent-strong)]" href={`/app/tickets/new?room=${roomId}`}>Laporkan kerusakan di ruang ini</Link></p> : null}
        <button className="button button-primary justify-self-start" disabled={pending} type="submit">Checkout ruang</button>
      </form> : null}
      {role === "ADMIN" && status === "CHECKED_IN" ? <button className="button button-primary" disabled={pending} type="button" onClick={() => void run(
        { title: "Selesaikan booking?", body: "Penggunaan ruangan dicatat selesai dan booking ditutup.", confirmLabel: "Selesaikan" },
        `/api/v1/bookings/${bookingId}/transitions`, { action: "COMPLETE", expected_version: version }, "Booking diselesaikan.",
      )}>Selesaikan booking</button> : null}
      {role === "ADMIN" && status === "APPROVED" ? <button className="button button-secondary" disabled={pending} type="button" onClick={() => void run(
        { title: "Tandai pemohon tidak hadir?", body: "Status ini final dan pemohon akan menerima pemberitahuan.", confirmLabel: "Tandai tidak hadir", tone: "danger" },
        `/api/v1/bookings/${bookingId}/transitions`, { action: "MARK_NO_SHOW", expected_version: version, reason: "Tidak check-in dalam jendela waktu" }, "Booking ditandai tidak hadir.",
      )}>Tandai tidak hadir</button> : null}
      {["PENDING_APPROVAL", "APPROVED"].includes(status) ? <form className="grid gap-2 border-t border-[var(--border)] pt-4" onSubmit={(event) => withReason(event, (value) => run(
        { title: "Batalkan booking ini?", body: "Pembatalan bersifat final dan slot akan dibuka kembali.", confirmLabel: "Batalkan booking", tone: "danger" },
        `/api/v1/bookings/${bookingId}/cancel`, { reason: value, expected_version: version }, "Booking dibatalkan.",
      ))}><label className="form-label" htmlFor="booking-cancel-reason">Alasan pembatalan</label><textarea className="form-control min-h-20" id="booking-cancel-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Batalkan booking</button></form> : null}
    </div>
    {confirmDialog}
  </section>;
}
