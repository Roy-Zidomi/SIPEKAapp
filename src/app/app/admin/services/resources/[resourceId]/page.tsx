import { CalendarCheck, CalendarX, Clock } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { ResourceBlackouts } from "@/components/admin/resource-blackouts";
import { ResourcePolicyForm } from "@/components/admin/resource-policy-form";
import { BookingStatusBadge } from "@/components/bookings/booking-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { formatDateTime } from "@/lib/format/datetime";
import { orNotFound } from "@/lib/http/page";
import { resourceAdminDetail } from "@/modules/bookings/queries";

export const metadata: Metadata = { title: "Kelola ruang booking" };

export default async function ManageBookableResourcePage({ params }: { params: Promise<{ resourceId: string }> }) {
  const actor = await requirePageActor(["ADMIN"]);
  const { resourceId } = await params;
  const detail = await orNotFound(withActorTransaction(actor, (tx) => resourceAdminDetail(tx, resourceId)));
  const { resource } = detail;
  const toItem = (blackout: (typeof detail.blackouts)[number]) => ({
    id: blackout.id,
    starts_at: blackout.starts_at.toISOString(),
    ends_at: blackout.ends_at.toISOString(),
    reason: blackout.reason,
    created_by_name: blackout.created_by_name,
  });

  return <div className="grid gap-6">
    <div>
      <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/admin/services#booking">Kembali ke layanan</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-[-0.03em]">{resource.name}</h1>
        <span className={`badge ${resource.is_active ? "badge-success" : "badge-danger"}`}>{resource.is_active ? "Aktif" : "Nonaktif"}</span>
      </div>
      <p className="mt-2 text-[var(--foreground-muted)]">{resource.building_name} · {resource.room_name} · <span className="font-mono text-sm">{resource.code}</span></p>
      <nav aria-label="Bagian halaman" className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
        <a className="status-chip" href="#aturan">Aturan & jam</a>
        <a className="status-chip" href="#penutupan">Penutupan jadwal{detail.blackouts.length ? ` · ${detail.blackouts.length}` : ""}</a>
        <a className="status-chip" href="#booking-mendatang">Booking mendatang{detail.upcomingBookings.length ? ` · ${detail.upcomingBookings.length}` : ""}</a>
      </nav>
    </div>

    <section className="panel scroll-mt-6 p-5 sm:p-6" id="aturan">
      <h2 className="card-title text-xl"><Clock aria-hidden="true" className="card-title-icon" size={20} />Aturan dan jam operasional</h2>
      <p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Pemohon melihat aturan ini saat mengajukan booking. Setiap perubahan tercatat di log aktivitas beserta alasannya.</p>
      <ResourcePolicyForm features={detail.features} hours={detail.hours} policy={resource} />
    </section>

    <section className="panel scroll-mt-6 p-5 sm:p-6" id="penutupan">
      <h2 className="card-title text-xl"><CalendarX aria-hidden="true" className="card-title-icon" size={20} />Penutupan jadwal</h2>
      <p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Tutup ruang untuk ujian, perbaikan, atau kegiatan kampus. Selama ditutup, ruang tidak dapat dipesan dan jadwalnya menampilkan alasan penutupan. <Link className="font-semibold text-[var(--accent-strong)]" href="/app/bookings/calendar">Lihat jadwal ruang</Link></p>
      <ResourceBlackouts blackouts={detail.blackouts.map(toItem)} pastBlackouts={detail.pastBlackouts.map(toItem)} resourceId={resource.id} resourceName={resource.name} />
    </section>

    <section className="panel scroll-mt-6 overflow-hidden" id="booking-mendatang">
      <div className="border-b border-[var(--border)] p-5">
        <h2 className="card-title text-xl"><CalendarCheck aria-hidden="true" className="card-title-icon" size={20} />Booking mendatang</h2>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">Permintaan yang menunggu, booking yang disetujui, dan yang sedang berlangsung di ruang ini.</p>
      </div>
      {detail.upcomingBookings.length ? <ul className="divide-y divide-[var(--border)]">{detail.upcomingBookings.map((booking) => <li key={booking.id}><Link className="grid gap-2 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[16rem_1fr_auto] sm:items-center" href={`/app/bookings/${booking.id}`}>
        <span className="text-sm font-semibold">{formatDateTime(booking.starts_at)} – {formatDateTime(booking.ends_at)}</span>
        <span className="text-sm text-[var(--foreground-muted)]">{booking.requester_name} · {booking.participant_count} orang · {booking.purpose}</span>
        <BookingStatusBadge status={booking.status} />
      </Link></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada booking mendatang.</p>}
    </section>
  </div>;
}
