"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

export function BookingActions({ bookingId, role, status, version }: { bookingId: string; role: string; status: string; version: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function run(path: string, body: object) {
    setPending(true);
    setError(undefined);
    try {
      await mutateApi(path, body);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tindakan booking gagal.");
    } finally {
      setPending(false);
    }
  }

  function reason(event: FormEvent<HTMLFormElement>, action: (value: string) => Promise<void> | void) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("reason") ?? "");
    return action(value);
  }

  const terminal = ["REJECTED", "CANCELLED", "COMPLETED", "NO_SHOW"].includes(status);
  if (terminal) return null;

  return <section className="panel p-5">
    <h2 className="text-lg font-semibold">Tindakan booking</h2>
    {error ? <p className="alert alert-error mt-4" role="alert">{error}</p> : null}
    <div className="mt-4 grid gap-4">
      {role === "ADMIN" && status === "PENDING_APPROVAL" ? <>
        <button className="button button-primary" disabled={pending} type="button" onClick={() => run(`/api/v1/bookings/${bookingId}/decisions`, { decision: "APPROVE", expected_version: version })}>Setujui booking</button>
        <form className="grid gap-2" onSubmit={(event) => reason(event, (value) => run(`/api/v1/bookings/${bookingId}/decisions`, { decision: "REJECT", reason: value, expected_version: version }))}><label className="form-label" htmlFor="booking-reject-reason">Alasan penolakan</label><textarea className="form-control min-h-20" id="booking-reject-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Tolak booking</button></form>
      </> : null}
      {role === "REPORTER" && status === "APPROVED" ? <button className="button button-primary" disabled={pending} type="button" onClick={() => run(`/api/v1/bookings/${bookingId}/check-in`, { expected_version: version })}>Check-in</button> : null}
      {role === "ADMIN" && status === "CHECKED_IN" ? <button className="button button-primary" disabled={pending} type="button" onClick={() => run(`/api/v1/bookings/${bookingId}/transitions`, { action: "COMPLETE", expected_version: version })}>Selesaikan booking</button> : null}
      {role === "ADMIN" && status === "APPROVED" ? <button className="button button-secondary" disabled={pending} type="button" onClick={() => run(`/api/v1/bookings/${bookingId}/transitions`, { action: "MARK_NO_SHOW", expected_version: version, reason: "Tidak check-in dalam jendela waktu" })}>Tandai tidak hadir</button> : null}
      {["PENDING_APPROVAL", "APPROVED"].includes(status) ? <form className="grid gap-2 border-t border-[var(--border)] pt-4" onSubmit={(event) => reason(event, (value) => run(`/api/v1/bookings/${bookingId}/cancel`, { reason: value, expected_version: version }))}><label className="form-label" htmlFor="booking-cancel-reason">Alasan pembatalan</label><textarea className="form-control min-h-20" id="booking-cancel-reason" minLength={3} name="reason" required /><button className="button button-secondary" disabled={pending} type="submit">Batalkan booking</button></form> : null}
    </div>
  </section>;
}
