import type { Metadata } from "next";
import Link from "next/link";

import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { roleLabels } from "@/lib/labels";
import { loanDeadlineSummary } from "@/modules/loans/queries";

export const metadata: Metadata = { title: "Ringkasan" };

const guidance = {
  REPORTER: {
    eyebrow: "Ruang pelapor",
    title: "Laporkan masalah dan pantau progresnya.",
    body: "Gunakan jalur fasilitas, helpdesk, booking, atau peminjaman sesuai kebutuhan kegiatan Anda.",
    action: { href: "/app/tickets/new", label: "Buat laporan" },
  },
  COORDINATOR: {
    eyebrow: "Antrean koordinasi",
    title: "Tentukan prioritas, pelaksana, dan hasil akhir.",
    body: "Antrean fasilitas dan helpdesk memakai workflow yang sama, dengan teknisi dipilih berdasarkan cakupan layanan.",
    action: { href: "/app/tickets", label: "Buka antrean" },
  },
  TECHNICIAN: {
    eyebrow: "Pekerjaan aktif",
    title: "Catat progres agar serah terima tetap utuh.",
    body: "Penugasan fasilitas maupun helpdesk hanya muncul bila Koordinator memilih akun Anda.",
    action: { href: "/app/tickets", label: "Lihat penugasan" },
  },
  ADMIN: {
    eyebrow: "Administrasi sistem",
    title: "Jaga akun dan data induk tetap valid.",
    body: "Kelola resource booking, inventaris alat, template kesiapan, serta akun tanpa mengambil alih keputusan operasional Koordinator.",
    action: { href: "/app/admin", label: "Kelola data" },
  },
} as const;

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const actor = await requirePageActor();
  const { reason } = await searchParams;
  const content = guidance[actor.role];
  const metrics = await withActorTransaction(actor, async (tx) => {
    if (actor.role === "REPORTER") {
      const rows = await tx<Array<{ facility_open: number; helpdesk_open: number; bookings_pending: number; loans_active: number }>>`
        select
          (select count(*)::int from app.tickets ticket join app.service_domains domain on domain.id = ticket.service_domain_id where domain.code = 'FACILITY' and ticket.status not in ('CLOSED', 'REJECTED', 'CANCELLED')) as facility_open,
          (select count(*)::int from app.tickets ticket join app.service_domains domain on domain.id = ticket.service_domain_id where domain.code <> 'FACILITY' and ticket.status not in ('CLOSED', 'REJECTED', 'CANCELLED')) as helpdesk_open,
          (select count(*)::int from app.bookings where status in ('PENDING_APPROVAL', 'APPROVED', 'CHECKED_IN')) as bookings_pending,
          (select count(*)::int from app.loan_requests where status in ('PENDING_APPROVAL', 'APPROVED', 'ON_LOAN')) as loans_active
      `;
      const value = rows[0];
      return [
        { label: "Laporan fasilitas aktif", value: value.facility_open, href: "/app/tickets" },
        { label: "Helpdesk aktif", value: value.helpdesk_open, href: "/app/helpdesk" },
        { label: "Booking berjalan", value: value.bookings_pending, href: "/app/bookings" },
        { label: "Peminjaman berjalan", value: value.loans_active, href: "/app/loans" },
      ];
    }
    if (actor.role === "COORDINATOR") {
      const rows = await tx<Array<{ facility_queue: number; helpdesk_queue: number; waiting_verification: number; not_ready: number }>>`
        select
          (select count(*)::int from app.tickets ticket join app.service_domains domain on domain.id = ticket.service_domain_id where domain.code = 'FACILITY' and ticket.status = 'SUBMITTED') as facility_queue,
          (select count(*)::int from app.tickets ticket join app.service_domains domain on domain.id = ticket.service_domain_id where domain.code <> 'FACILITY' and ticket.status = 'SUBMITTED') as helpdesk_queue,
          (select count(*)::int from app.tickets where status = 'RESOLVED') as waiting_verification,
          (select count(*)::int from app.readiness_room_summaries(null::uuid) where status = 'NOT_READY') as not_ready
      `;
      const value = rows[0];
      return [
        { label: "Laporan baru", value: value.facility_queue, href: "/app/tickets?status=SUBMITTED" },
        { label: "Helpdesk baru", value: value.helpdesk_queue, href: "/app/helpdesk?status=SUBMITTED" },
        { label: "Menunggu verifikasi", value: value.waiting_verification, href: "/app/tickets?status=RESOLVED" },
        { label: "Ruang belum siap", value: value.not_ready, href: "/app/readiness" },
      ];
    }
    if (actor.role === "TECHNICIAN") {
      const rows = await tx<Array<{ facility_active: number; helpdesk_active: number; waiting: number }>>`
        select
          count(*) filter (where domain.code = 'FACILITY' and ticket.status in ('ASSIGNED', 'IN_PROGRESS', 'WAITING'))::int as facility_active,
          count(*) filter (where domain.code <> 'FACILITY' and ticket.status in ('ASSIGNED', 'IN_PROGRESS', 'WAITING'))::int as helpdesk_active,
          count(*) filter (where ticket.status = 'WAITING')::int as waiting
        from app.ticket_assignments assignment
        join app.technicians technician on technician.id = assignment.internal_technician_id
        join app.tickets ticket on ticket.id = assignment.ticket_id
        join app.service_domains domain on domain.id = ticket.service_domain_id
        where assignment.status = 'ACTIVE' and technician.user_id = ${actor.id}
      `;
      const value = rows[0];
      return [
        { label: "Tugas fasilitas", value: value.facility_active, href: "/app/tickets" },
        { label: "Tugas helpdesk", value: value.helpdesk_active, href: "/app/helpdesk" },
        { label: "Sedang menunggu", value: value.waiting, href: "/app/tickets?status=WAITING" },
        { label: "Checklist ruang", value: "Buka", href: "/app/readiness" },
      ];
    }
    const rows = await tx<Array<{ bookings: number; loans: number; resources: number; assets: number }>>`
      select
        (select count(*)::int from app.bookings where status = 'PENDING_APPROVAL') as bookings,
        (select count(*)::int from app.loan_requests where status = 'PENDING_APPROVAL') as loans,
        (select count(*)::int from app.bookable_resources where is_active) as resources,
        (select count(*)::int from app.equipment_assets where is_active) as assets
    `;
    const deadlines = await loanDeadlineSummary(tx);
    const value = rows[0];
    return [
      { label: "Booking menunggu", value: value.bookings, href: "/app/bookings?status=PENDING_APPROVAL" },
      { label: "Pinjaman menunggu", value: value.loans, href: "/app/loans?status=PENDING_APPROVAL" },
      { label: "Jatuh tempo 48 jam", value: deadlines.dueSoon, href: "/app/loans?deadline=DUE_SOON" },
      { label: "Pinjaman terlambat", value: deadlines.overdue, href: "/app/loans?deadline=OVERDUE" },
      { label: "Resource aktif", value: value.resources, href: "/app/admin/services" },
      { label: "Aset pinjaman", value: value.assets, href: "/app/admin/services" },
    ];
  });
  return (
    <div className="grid gap-6">
      {reason === "forbidden" ? (
        <p className="alert alert-warning" role="status">Halaman yang Anda buka tidak tersedia untuk peran {roleLabels[actor.role]}. Anda diarahkan ke ringkasan.</p>
      ) : null}
      <section className="panel overflow-hidden">
        <div className="border-b border-[var(--border)] p-6 sm:p-8">
          <p className="eyebrow">{content.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-[-0.03em]">{content.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">{content.body}</p>
          <Link className="button button-primary mt-6" href={content.action.href}>{content.action.label}</Link>
        </div>
        <div className={`grid gap-px bg-[var(--border)] sm:grid-cols-2 ${actor.role === "ADMIN" ? "lg:grid-cols-3" : "xl:grid-cols-4"}`}>
          {metrics.map((metric) => <Link className="bg-[var(--surface)] p-5 transition-colors hover:bg-[var(--surface-muted)]" href={metric.href} key={metric.label}><p className="metric-label">{metric.label}</p><p className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{metric.value}</p></Link>)}
        </div>
      </section>
    </div>
  );
}
