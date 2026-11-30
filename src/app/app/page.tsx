import type { Icon } from "@phosphor-icons/react";
import {
  ArrowUUpLeft, CalendarCheck, ChartBar, CheckCircle, ClipboardText, Clock, DoorOpen, Gauge, Hourglass, Lifebuoy,
  ListChecks, Package, SealCheck, Star, Timer, Toolbox, UsersThree, Warning, Wrench,
} from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { BarList, DailyColumns, PeriodTabs, StatTile } from "@/components/analytics/charts";
import { StatusBadge } from "@/components/tickets/status-badge";
import type { Actor } from "@/lib/auth/actor";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction, type TransactionSql } from "@/lib/db/transaction";
import { formatDateTime } from "@/lib/format/datetime";
import { assetStatusLabels, labelOf, priorityLabels, roleLabels, ticketStatusLabels } from "@/lib/labels";
import { formatDurationHours, formatPercent, periodFromParam, type AnalyticsPeriod } from "@/modules/analytics/domain";
import { serviceAnalytics, ticketAnalytics } from "@/modules/analytics/queries";
import { lastHousekeepingRun } from "@/modules/housekeeping/monitoring";
import { followedTickets } from "@/modules/tickets/followers";
import { historyWindowDays, recurringProblems, recurringThreshold } from "@/modules/rooms/history";
import { loanDeadlineSummary } from "@/modules/loans/queries";

export const metadata: Metadata = { title: "Ringkasan" };

const guidance = {
  REPORTER: {
    eyebrow: "Ruang pelapor",
    title: "Laporkan masalah dan pantau progresnya",
    body: "Gunakan jalur fasilitas, helpdesk, booking, atau peminjaman sesuai kebutuhan kegiatan Anda.",
    action: { href: "/app/tickets/new", label: "Buat laporan" },
  },
  COORDINATOR: {
    eyebrow: "Antrean koordinasi",
    title: "Tentukan prioritas, pelaksana, dan hasil akhir",
    body: "Antrean fasilitas dan helpdesk memakai alur kerja yang sama, dengan teknisi dipilih berdasarkan cakupan layanan.",
    action: { href: "/app/tickets", label: "Buka antrean" },
  },
  TECHNICIAN: {
    eyebrow: "Pekerjaan aktif",
    title: "Catat progres agar serah terima tetap utuh",
    body: "Penugasan fasilitas maupun helpdesk hanya muncul bila Koordinator memilih akun Anda.",
    action: { href: "/app/tickets", label: "Lihat penugasan" },
  },
  ADMIN: {
    eyebrow: "Administrasi sistem",
    title: "Jaga akun dan data induk tetap valid",
    body: "Kelola ruang booking, inventaris alat, template kesiapan, serta akun tanpa mengambil alih keputusan operasional Koordinator.",
    action: { href: "/app/admin", label: "Kelola data" },
  },
} as const;

type Metric = { label: string; value: number | string; href: string; icon: Icon };
type TicketRow = { id: string; ticket_number: string; title: string; status: string; priority: string | null; submitted_at: Date; location: string };

async function roleMetrics(tx: TransactionSql, actor: Actor): Promise<Metric[]> {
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
      { label: "Laporan fasilitas aktif", value: value.facility_open, href: "/app/tickets", icon: ClipboardText },
      { label: "Helpdesk aktif", value: value.helpdesk_open, href: "/app/helpdesk", icon: Lifebuoy },
      { label: "Booking berjalan", value: value.bookings_pending, href: "/app/bookings", icon: CalendarCheck },
      { label: "Peminjaman berjalan", value: value.loans_active, href: "/app/loans", icon: Package },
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
      { label: "Laporan baru", value: value.facility_queue, href: "/app/tickets?status=SUBMITTED", icon: ClipboardText },
      { label: "Helpdesk baru", value: value.helpdesk_queue, href: "/app/helpdesk?status=SUBMITTED", icon: Lifebuoy },
      { label: "Menunggu verifikasi", value: value.waiting_verification, href: "/app/tickets?status=RESOLVED", icon: SealCheck },
      { label: "Ruang belum siap", value: value.not_ready, href: "/app/readiness", icon: DoorOpen },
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
      { label: "Tugas fasilitas", value: value.facility_active, href: "/app/tickets", icon: Wrench },
      { label: "Tugas helpdesk", value: value.helpdesk_active, href: "/app/helpdesk", icon: Lifebuoy },
      { label: "Sedang menunggu", value: value.waiting, href: "/app/tickets?status=WAITING", icon: Hourglass },
      { label: "Checklist ruang", value: "Buka", href: "/app/readiness", icon: ListChecks },
    ];
  }
  const rows = await tx<Array<{ bookings: number; loans: number; resources: number; maintenance: number }>>`
    select
      (select count(*)::int from app.bookings where status = 'PENDING_APPROVAL') as bookings,
      (select count(*)::int from app.loan_requests where status = 'PENDING_APPROVAL') as loans,
      (select count(*)::int from app.bookable_resources where is_active) as resources,
      (select count(*)::int from app.equipment_assets where status = 'MAINTENANCE') as maintenance
  `;
  const deadlines = await loanDeadlineSummary(tx);
  const value = rows[0];
  return [
    { label: "Booking menunggu", value: value.bookings, href: "/app/bookings?status=PENDING_APPROVAL", icon: CalendarCheck },
    { label: "Pinjaman menunggu", value: value.loans, href: "/app/loans?status=PENDING_APPROVAL", icon: Package },
    { label: "Jatuh tempo 48 jam", value: deadlines.dueSoon, href: "/app/loans?deadline=DUE_SOON", icon: Clock },
    { label: "Pinjaman terlambat", value: deadlines.overdue, href: "/app/loans?deadline=OVERDUE", icon: Warning },
    { label: "Ruang booking aktif", value: value.resources, href: "/app/admin/services#booking", icon: DoorOpen },
    { label: "Aset dalam perawatan", value: value.maintenance, href: "/app/admin/services#alat", icon: Toolbox },
  ];
}

// Reporters see their latest tickets; technicians their active tasks, most urgent first.
async function ticketList(tx: TransactionSql, actor: Actor): Promise<TicketRow[]> {
  if (actor.role === "REPORTER") {
    return tx<TicketRow[]>`
      select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority, ticket.submitted_at,
        coalesce(ticket.location_snapshot #>> '{room,name}', '') as location
      from app.tickets ticket
      where ticket.reporter_id = ${actor.id}
      order by ticket.submitted_at desc
      limit 5
    `;
  }
  if (actor.role === "TECHNICIAN") {
    return tx<TicketRow[]>`
      select ticket.id, ticket.ticket_number, ticket.title, ticket.status, ticket.priority, ticket.submitted_at,
        concat_ws(' · ', ticket.location_snapshot #>> '{building,name}', ticket.location_snapshot #>> '{room,name}') as location
      from app.ticket_assignments assignment
      join app.technicians technician on technician.id = assignment.internal_technician_id
      join app.tickets ticket on ticket.id = assignment.ticket_id
      where assignment.status = 'ACTIVE' and technician.user_id = ${actor.id}
        and ticket.status in ('ASSIGNED', 'IN_PROGRESS', 'WAITING')
      order by array_position(array['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']::text[], ticket.priority::text), ticket.submitted_at
      limit 6
    `;
  }
  return [];
}

const ratingLabelsByStars: Record<string, string> = {
  5: "★★★★★ Sangat puas", 4: "★★★★ Puas", 3: "★★★ Cukup", 2: "★★ Tidak puas", 1: "★ Sangat tidak puas",
};

function Card({ title, icon: IconComponent, children, className = "" }: { title: string; icon: Icon; children: ReactNode; className?: string }) {
  return <section className={`panel p-5 ${className}`}>
    <h3 className="card-title"><IconComponent aria-hidden="true" className="card-title-icon" size={18} />{title}</h3>
    <div className="mt-4">{children}</div>
  </section>;
}

async function coordinatorAnalytics({ tx, period }: { tx: TransactionSql; period: AnalyticsPeriod }) {
  const data = await ticketAnalytics(tx, period);
  const recurring = await recurringProblems(tx);
  return <AnalyticsFrame period={period} title="Analitik laporan" description="Laporan fasilitas dan helpdesk yang masuk, diselesaikan, dan masih terbuka.">
    <div className="grid grid-cols-2 gap-px bg-[var(--border)] xl:grid-cols-4">
      <StatTile icon={ClipboardText} label="Laporan masuk" value={data.received} />
      <StatTile icon={CheckCircle} label="Laporan ditutup" value={data.closed} hint={data.rejectedOrCancelled ? `${data.rejectedOrCancelled} ditolak/dibatalkan` : undefined} />
      <StatTile hint="Dari dikirim sampai ditriage" icon={Timer} label="Median triage" value={formatDurationHours(data.medianTriageHours)} />
      <StatTile hint="Dari dikirim sampai ditutup" icon={Hourglass} label="Median penyelesaian" value={formatDurationHours(data.medianResolutionHours)} />
      <StatTile hint="Ditutup sebelum target prioritasnya" icon={Gauge} label="Selesai tepat waktu" value={formatPercent(data.onTimeRate)} />
      <StatTile hint="Laporan terbuka saat ini" href="/app/tickets?target=OVERDUE&sort=target" icon={Warning} label="Melewati target" value={data.overdueOpen} />
      <StatTile hint="Diterima pada verifikasi pertama" icon={SealCheck} label="Lolos verifikasi" value={formatPercent(data.firstPassAcceptance)} />
      <StatTile hint={data.satisfaction.total ? `dari ${data.satisfaction.total} penilaian` : "Belum ada penilaian"} icon={Star} label="Kepuasan pelapor" value={data.satisfaction.average === null ? "-" : `${data.satisfaction.average.toLocaleString("id-ID")} / 5`} />
    </div>
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <Card className="lg:col-span-2" icon={ChartBar} title="Laporan per hari"><DailyColumns firstLabel="Masuk" points={data.daily} secondLabel="Ditutup" /></Card>
      <Card icon={ListChecks} title="Laporan terbuka per status"><BarList empty="Tidak ada laporan terbuka." items={data.backlog} labels={ticketStatusLabels} /></Card>
      <Card icon={Warning} title="Prioritas laporan terbuka"><BarList empty="Tidak ada laporan terbuka." items={data.openByPriority} labels={{ ...priorityLabels, UNSET: "Belum ditentukan" }} /></Card>
      <Card icon={Wrench} title="Kategori terbanyak"><BarList items={data.byCategory} /></Card>
      <Card icon={DoorOpen} title="Gedung terbanyak"><BarList items={data.byBuilding} /></Card>
      <Card icon={Star} title="Penilaian pelapor"><BarList empty="Belum ada penilaian pada periode ini." items={data.satisfaction.total ? data.satisfaction.distribution : []} labels={ratingLabelsByStars} /></Card>
      <Card icon={ArrowUUpLeft} title={`Ruang dengan masalah berulang (${historyWindowDays} hari)`}>
        {recurring.length ? <ul className="divide-y divide-[var(--border)]">{recurring.map((item) => <li key={`${item.room_id}-${item.category_name}`}><Link className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-[var(--accent-strong)]" href={`/app/rooms/${item.room_id}`}><span><strong>{item.room_name}</strong> <span className="text-sm text-[var(--foreground-muted)]">· {item.building_name} · {item.category_name}</span></span><span className="badge badge-danger">{item.total} laporan</span></Link></li>)}</ul> : <p className="text-sm text-[var(--foreground-muted)]">Tidak ada kategori yang dilaporkan {recurringThreshold} kali atau lebih di ruangan yang sama.</p>}
      </Card>
      <Card className="lg:col-span-2" icon={UsersThree} title="Beban teknisi internal saat ini">
        {data.technicianLoad.length ? <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Teknisi</th><th>Tugas aktif</th><th>Menunggu</th></tr></thead><tbody>{data.technicianLoad.map((row) => <tr key={row.id}><td>{row.label}</td><td className="tabular-nums">{row.active}</td><td className="tabular-nums">{row.waiting}</td></tr>)}</tbody></table></div> : <p className="text-sm text-[var(--foreground-muted)]">Belum ada tugas aktif.</p>}
      </Card>
    </div>
  </AnalyticsFrame>;
}

async function adminAnalytics({ tx, period }: { tx: TransactionSql; period: AnalyticsPeriod }) {
  const data = await serviceAnalytics(tx, period);
  const housekeeping = await lastHousekeepingRun(tx);
  return <AnalyticsFrame period={period} title="Analitik layanan" description="Pemakaian booking ruang dan peminjaman alat.">
    <div className="grid grid-cols-2 gap-px bg-[var(--border)] xl:grid-cols-5">
      <StatTile icon={CalendarCheck} label="Booking diajukan" value={data.bookings.submitted} hint={data.bookings.expired ? `${data.bookings.expired} kedaluwarsa tanpa keputusan` : undefined} />
      <StatTile hint="Disetujui dari yang diputuskan" icon={SealCheck} label="Persetujuan booking" value={formatPercent(data.approvalRate)} />
      <StatTile hint="Dari booking yang berakhir" icon={Clock} label="Tidak hadir" value={formatPercent(data.noShowRate)} />
      <StatTile icon={Package} label="Peminjaman diajukan" value={data.loans.submitted} hint={data.loans.expired ? `${data.loans.expired} kedaluwarsa` : undefined} />
      <StatTile hint={`dari ${data.loans.returned} pengembalian`} icon={Wrench} label="Kembali rusak" value={data.loans.returnedWithIssue} />
    </div>
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <Card className="lg:col-span-2" icon={ChartBar} title="Permintaan per hari"><DailyColumns firstLabel="Booking" points={data.daily} secondLabel="Peminjaman" /></Card>
      <Card icon={DoorOpen} title="Ruang paling banyak dipakai"><BarList items={data.topResources} unit="jam" /></Card>
      <Card icon={Package} title="Alat paling banyak diminta"><BarList items={data.topEquipment} unit="unit" /></Card>
      <Card icon={Toolbox} title="Status aset saat ini"><BarList empty="Belum ada aset." items={data.assets} labels={assetStatusLabels} /></Card>
      <Card icon={Timer} title="Perapian otomatis">
        {housekeeping ? <div className="grid gap-2 text-sm">
          <p><span className={`badge ${housekeeping.status === "SUCCEEDED" && !housekeeping.stale ? "badge-success" : "badge-warning"}`}>{housekeeping.status === "FAILED" ? "Gagal" : housekeeping.stale ? "Perlu diperiksa" : "Berjalan normal"}</span></p>
          <p className="text-[var(--foreground-muted)]">Eksekusi terakhir {formatDateTime(housekeeping.completedAt)}.</p>
          {housekeeping.result ? <p className="text-[var(--foreground-muted)]">{housekeeping.result.bookings.expired + housekeeping.result.loans.expired_pending + housekeeping.result.loans.expired_unclaimed} permintaan diakhiri, {housekeeping.result.loans.assets_released} aset dilepas, {housekeeping.result.attachments.removed} lampiran dibersihkan.</p> : null}
          {housekeeping.errorMessage ? <p className="alert alert-error">{housekeeping.errorMessage}</p> : null}
          {housekeeping.stale ? <p className="text-[var(--foreground-muted)]">Belum ada eksekusi berhasil dalam 26 jam. Periksa Vercel Cron dan <code>CRON_SECRET</code>.</p> : null}
        </div> : <p className="text-sm text-[var(--foreground-muted)]">Perapian otomatis belum pernah berjalan. Perapian dijadwalkan setiap hari sekitar pukul 00.00 WIB.</p>}
        <Link className="mt-3 inline-block text-sm font-semibold text-[var(--accent-strong)]" href="/app/loans">Lihat otomasi pengingat pinjaman</Link>
      </Card>
    </div>
  </AnalyticsFrame>;
}

function AnalyticsFrame({ period, title, description, children }: { period: AnalyticsPeriod; title: string; description: string; children: ReactNode }) {
  return <section aria-labelledby="analytics-title" className="panel overflow-hidden">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] p-5">
      <div><h2 className="text-xl font-semibold" id="analytics-title">{title}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{description} Periode {period} hari terakhir, waktu WIB.</p></div>
      <PeriodTabs basePath="/app" current={period} />
    </div>
    {children}
  </section>;
}

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ reason?: string; period?: string }> }) {
  const actor = await requirePageActor();
  const { reason, period: rawPeriod } = await searchParams;
  const period = periodFromParam(rawPeriod);
  const content = guidance[actor.role];
  const { metrics, tickets, followed, analytics } = await withActorTransaction(actor, async (tx) => ({
    metrics: await roleMetrics(tx, actor),
    tickets: await ticketList(tx, actor),
    followed: actor.role === "REPORTER" ? await followedTickets(tx) : [],
    analytics: actor.role === "COORDINATOR"
      ? await coordinatorAnalytics({ tx, period })
      : actor.role === "ADMIN" ? await adminAnalytics({ tx, period }) : null,
  }));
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
        <div className={`grid grid-cols-2 gap-px bg-[var(--border)] ${actor.role === "ADMIN" ? "lg:grid-cols-3" : "xl:grid-cols-4"}`}>
          {metrics.map((metric) => <StatTile href={metric.href} icon={metric.icon} key={metric.label} label={metric.label} value={metric.value} />)}
        </div>
      </section>
      {actor.role === "REPORTER" || actor.role === "TECHNICIAN" ? <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-5">
          <h2 className="text-xl font-semibold">{actor.role === "REPORTER" ? "Laporan terbaru Anda" : "Tugas aktif, paling mendesak dahulu"}</h2>
          <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/tickets">Lihat semua</Link>
        </div>
        {tickets.length ? <ul className="divide-y divide-[var(--border)]">{tickets.map((ticket) => <li key={ticket.id}><Link className="grid gap-1 p-4 transition-colors hover:bg-[var(--surface-muted)] sm:grid-cols-[1fr_auto] sm:items-center" href={`/app/tickets/${ticket.id}`}>
          <div className="min-w-0"><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{ticket.ticket_number}</p><p className="mt-1 truncate font-semibold">{ticket.title}</p><p className="mt-1 text-sm text-[var(--foreground-muted)]">{[ticket.location, formatDateTime(ticket.submitted_at), ticket.priority ? `Prioritas ${labelOf(priorityLabels, ticket.priority).toLowerCase()}` : null].filter(Boolean).join(" · ")}</p></div>
          <StatusBadge status={ticket.status} />
        </Link></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">{actor.role === "REPORTER" ? "Anda belum membuat laporan." : "Tidak ada tugas aktif saat ini."}</p>}
      </section> : null}
      {followed.length ? <section className="panel overflow-hidden">
        <div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Laporan yang Anda ikuti</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Masalah yang juga Anda alami dan sedang ditangani.</p></div>
        <ul className="divide-y divide-[var(--border)]">{followed.map((ticket) => <li key={ticket.id}><Link className="grid gap-1 p-4 transition-colors hover:bg-[var(--surface-muted)] sm:grid-cols-[1fr_auto] sm:items-center" href={`/app/tickets/${ticket.id}`}>
          <div className="min-w-0"><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{ticket.ticket_number}</p><p className="mt-1 truncate font-semibold">{ticket.title}</p><p className="mt-1 text-sm text-[var(--foreground-muted)]">{[ticket.room_name, `${ticket.affected} orang terdampak`].filter(Boolean).join(" · ")}</p></div>
          <StatusBadge status={ticket.status} />
        </Link></li>)}</ul>
      </section> : null}
      {analytics}
    </div>
  );
}
