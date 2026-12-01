import { ClockCounterClockwise, Info } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { BookingActions } from "@/components/bookings/booking-actions";
import { BookingStatusBadge } from "@/components/bookings/booking-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { orNotFound } from "@/lib/http/page";
import { bookingDetail } from "@/modules/bookings/queries";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Detail booking" };

export default async function BookingDetailPage({ params, searchParams }: { params: Promise<{ bookingId: string }>; searchParams: Promise<{ created?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const { bookingId } = await params;
  const detail = await orNotFound(withActorTransaction(actor, (tx) => bookingDetail(tx, bookingId)));
  const booking = detail.booking;
  const query = await searchParams;
  return <div><Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/bookings">Kembali ke booking</Link>{query.created ? <p className="alert alert-info mt-5" role="status">Booking berhasil diajukan dan menunggu keputusan Admin.</p> : null}<div className="mt-5 flex flex-wrap items-start justify-between gap-4"><div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{String(booking.resource_code)}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{String(booking.resource_name)}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">{String(booking.building_name)} - {String(booking.room_name)}</p></div><BookingStatusBadge status={String(booking.status)} /></div><div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"><div className="grid gap-6"><section className="panel p-5 sm:p-6"><h2 className="card-title text-lg"><Info aria-hidden="true" className="card-title-icon" size={20} />Detail booking</h2><dl className="detail-grid mt-5"><div><dt>Pemohon</dt><dd>{String(booking.requester_name)}</dd></div><div><dt>Peserta</dt><dd>{String(booking.participant_count)} orang</dd></div><div><dt>Mulai</dt><dd>{formatDateTime(booking.starts_at, "Belum tersedia")}</dd></div><div><dt>Selesai</dt><dd>{formatDateTime(booking.ends_at, "Belum tersedia")}</dd></div><div><dt>Check-in</dt><dd>{formatDateTime(booking.checked_in_at, "Belum tersedia")}</dd></div><div><dt>Diputuskan oleh</dt><dd>{booking.decided_by_name ? String(booking.decided_by_name) : "Menunggu Admin"}</dd></div></dl><div className="mt-5 border-t border-[var(--border)] pt-5"><h3 className="font-semibold">Tujuan penggunaan</h3><p className="mt-2 whitespace-pre-wrap leading-7">{String(booking.purpose)}</p></div>{booking.decision_reason ? <p className="alert alert-warning mt-5"><strong>Catatan keputusan:</strong> {String(booking.decision_reason)}</p> : null}</section><section className="panel p-5 sm:p-6"><h2 className="card-title text-lg"><ClockCounterClockwise aria-hidden="true" className="card-title-icon" size={20} />Riwayat</h2><ol className="timeline mt-5">{detail.history.map((event) => <li key={String(event.id)}><p className="font-semibold"><BookingStatusBadge status={String(event.to_status)} /></p><p className="mt-2 text-sm text-[var(--foreground-muted)]">{formatDateTime(event.changed_at, "Belum tersedia")} - {String(event.changed_by_name ?? "Sistem")}</p>{event.reason ? <p className="mt-2 text-sm">{String(event.reason)}</p> : null}</li>)}</ol></section></div><div className="lg:sticky lg:top-6"><BookingActions bookingId={bookingId} role={actor.role} roomId={booking.room_id ? String(booking.room_id) : undefined} status={String(booking.status)} version={Number(booking.version)} /></div></div></div>;
}
