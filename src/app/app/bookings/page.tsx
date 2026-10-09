import type { Metadata } from "next";
import Link from "next/link";

import { BookingStatusBadge } from "@/components/bookings/booking-status-badge";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam } from "@/lib/http/pagination";
import { bookingStatusLabels, bookingStatuses } from "@/modules/bookings/domain";
import { listBookings } from "@/modules/bookings/queries";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Booking ruang" };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const query = await searchParams;
  const rawStatus = query.status;
  const page = pageFromParam(query.page);
  const status = rawStatus && bookingStatuses.includes(rawStatus as never) ? rawStatus : undefined;
  const bookings = await withActorTransaction(actor, (tx) => listBookings(tx, { status, page }));
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Booking ruang</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{actor.role === "ADMIN" ? "Antrean booking" : "Booking Anda"}</h1><p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">{actor.role === "ADMIN" ? "Periksa waktu, kapasitas, dan tujuan sebelum mengambil keputusan." : "Pantau persetujuan, check-in, dan riwayat penggunaan ruang."}</p></div><div className="flex flex-wrap gap-2"><Link className="button button-secondary" href="/app/bookings/calendar">Lihat jadwal ruang</Link>{actor.role === "REPORTER" ? <Link className="button button-primary" href="/app/bookings/new">Ajukan booking</Link> : null}</div></div>
    <form className="panel mt-6 flex flex-wrap items-end gap-3 p-4" method="get"><div className="min-w-56"><label className="form-label" htmlFor="booking-status-filter">Status</label><select className="form-control" defaultValue={status ?? ""} id="booking-status-filter" name="status"><option value="">Semua status</option>{bookingStatuses.map((item) => <option key={item} value={item}>{bookingStatusLabels[item]}</option>)}</select></div><button className="button button-secondary" type="submit">Terapkan</button></form>
    <div className="panel mt-4 overflow-hidden">{bookings.items.length ? <ul className="divide-y divide-[var(--border)]">{bookings.items.map((booking) => <li key={String(booking.id)}><Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[11rem_1fr_auto] sm:items-center" href={`/app/bookings/${booking.id}`}><div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{String(booking.resource_code)}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">{formatDateTime(booking.starts_at)}</p></div><div><h2 className="font-semibold">{String(booking.resource_name)}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{actor.role === "ADMIN" ? `${String(booking.requester_name)} - ` : ""}{String(booking.purpose)}</p></div><BookingStatusBadge status={String(booking.status)} /></Link></li>)}</ul> : <div className="p-10 text-center"><h2 className="font-semibold">Belum ada booking</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Booking yang sesuai filter akan tampil di sini.</p></div>}</div>
    <Pagination basePath="/app/bookings" params={{ status }} page={page.page} pageSize={page.page_size} total={bookings.total} shown={bookings.items.length} />
  </div>;
}
