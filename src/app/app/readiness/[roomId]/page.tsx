import { CalendarCheck, Chair, DoorOpen, ListChecks, NotePencil, Warning } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { KnownIssues } from "@/components/announcements/announcement-views";
import { ReadinessCheckForm } from "@/components/readiness/readiness-check-form";
import { ReadinessStatusBadge } from "@/components/readiness/readiness-status-badge";
import { RoomOpenTickets } from "@/components/tickets/room-open-tickets";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { orNotFound } from "@/lib/http/page";
import { announcementApplies, announcementPhase } from "@/modules/announcements/model";
import { currentAnnouncements } from "@/modules/announcements/service";
import { readinessRoomDetail } from "@/modules/readiness/queries";
import { roomOverview } from "@/modules/rooms/overview";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Detail kesiapan ruang" };

// Also the page a room's QR code opens (PRD CLS-F04): status, facilities, bookable
// space and a way to report a problem. Internal check notes and the checker's name
// stay with coordinators and technicians in scope (CLS-AC02).
export default async function ReadinessRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const actor = await requirePageActor();
  const { roomId } = await params;
  const now = new Date();
  const { detail, overview, announcements } = await orNotFound(withActorTransaction(actor, async (tx) => {
    // The room lookups come first: they turn an unknown or malformed id into "not found".
    const detail = await readinessRoomDetail(tx, actor, roomId);
    const overview = await roomOverview(tx, roomId);
    const buildingId = (await tx<Array<{ building_id: string }>>`select building_id from app.rooms where id = ${roomId}`)[0]?.building_id ?? null;
    return {
      detail,
      overview,
      announcements: (await currentAnnouncements(tx, { now }))
        .filter((item) => announcementPhase(item, now) === "ACTIVE" && announcementApplies(item, { buildingId })),
    };
  }));
  const room = detail.room;
  return <div>
    <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/readiness">Kembali ke daftar</Link>
    <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
      <div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{String(room.room_code)}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{String(room.room_name)}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">{String(room.building_name)}</p>{actor.role === "COORDINATOR" ? <Link className="mt-2 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/rooms/${roomId}`}>Riwayat laporan ruangan</Link> : null}{actor.role === "ADMIN" ? <Link className="mt-2 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/admin/qr?room=${roomId}`}>Cetak label QR ruang ini</Link> : null}</div>
      <ReadinessStatusBadge status={String(room.status)} />
    </div>
    {announcements.length ? <div className="mt-6"><KnownIssues intro="Pengumuman yang berlaku untuk gedung ini atau seluruh kampus. Bila masalah Anda sama, tim sudah menanganinya." items={announcements} viewerRole={actor.role} /></div> : null}
    {actor.role === "REPORTER" ? <section className="panel mt-6 grid gap-4 p-5 sm:p-6" aria-labelledby="room-report-title">
      <div>
        <h2 id="room-report-title" className="card-title text-lg"><Warning aria-hidden="true" className="card-title-icon" size={20} />Ada masalah di ruang ini?</h2>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">Lokasi laporan terisi otomatis. Periksa dulu laporan yang sudah ada agar tidak mengirim laporan ganda.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link className="button button-primary" href={`/app/tickets/new?room=${roomId}`}>Laporkan kerusakan</Link>
        <Link className="button button-secondary" href={`/app/helpdesk/new?room=${roomId}`}>Minta bantuan teknologi</Link>
      </div>
      <RoomOpenTickets roomId={roomId} />
    </section> : null}
    <section className="panel mt-6 p-5 sm:p-6">
      <h2 className="card-title text-lg"><DoorOpen aria-hidden="true" className="card-title-icon" size={20} />Status saat ini</h2>
      <dl className="detail-grid mt-5"><div><dt>Terakhir diperiksa</dt><dd>{formatDateTime(room.checked_at, "Belum tersedia")}</dd></div><div><dt>Berlaku sampai</dt><dd>{formatDateTime(room.valid_until, "Belum tersedia")}</dd></div></dl>
      {String(room.status) === "NOT_CHECKED" ? <p className="alert alert-warning mt-5">Belum ada pemeriksaan yang masih berlaku. Status ini bukan jaminan bahwa ruangan siap digunakan.</p> : null}
    </section>
    {overview.facilities.length ? <section className="panel mt-6 p-5 sm:p-6" aria-labelledby="room-facilities-title">
      <h2 id="room-facilities-title" className="card-title text-lg"><Chair aria-hidden="true" className="card-title-icon" size={20} />Fasilitas di ruang ini</h2>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">{overview.facilities.map((facility) => <li className="rounded-[var(--radius-control)] border border-[var(--border)] px-4 py-3" key={facility.id}><span className="font-semibold">{facility.name}</span>{facility.asset_code ? <span className="ml-2 font-mono text-xs text-[var(--foreground-muted)]">{facility.asset_code}</span> : null}</li>)}</ul>
    </section> : null}
    {overview.resources.length && (actor.role === "REPORTER" || actor.role === "ADMIN") ? <section className="panel mt-6 p-5 sm:p-6" aria-labelledby="room-booking-title">
      <h2 id="room-booking-title" className="card-title text-lg"><CalendarCheck aria-hidden="true" className="card-title-icon" size={20} />Booking ruang</h2>
      <ul className="mt-4 grid gap-3">{overview.resources.map((resource) => <li className="flex flex-wrap items-center justify-between gap-3" key={resource.id}>
        <span className="font-semibold">{resource.name}</span>
        {actor.role === "REPORTER"
          ? <span className="flex flex-wrap gap-2"><Link className="button button-secondary button-compact" href={`/app/bookings/calendar?resource=${resource.id}`}>Lihat jadwal</Link><Link className="button button-primary button-compact" href={`/app/bookings/new?resource=${resource.id}`}>Ajukan booking</Link></span>
          : <Link className="button button-secondary button-compact" href={`/app/admin/services/resources/${resource.id}`}>Kelola aturan dan penutupan</Link>}
      </li>)}</ul>
    </section> : null}
    {detail.latest_check ? <section className="panel mt-6 p-5 sm:p-6"><h2 className="card-title text-lg"><ListChecks aria-hidden="true" className="card-title-icon" size={20} />Hasil pemeriksaan internal</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Diperiksa oleh {String(detail.latest_check.checked_by_name ?? "Petugas")} pada {formatDateTime(detail.latest_check.checked_at, "Belum tersedia")}.</p>{detail.latest_check.summary_notes ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{String(detail.latest_check.summary_notes)}</p> : null}<ul className="mt-5 grid gap-3">{detail.results.map((result) => <li className="rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={String(result.id)}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{String(result.label_snapshot)}</strong><span className={`badge ${result.result === "PASS" ? "badge-success" : result.result === "FAIL" ? "badge-danger" : "badge-info"}`}>{result.result === "PASS" ? "Lulus" : result.result === "FAIL" ? "Gagal" : "Tidak berlaku"}</span></div>{result.notes ? <p className="mt-2 text-sm">{String(result.notes)}</p> : null}{result.ticket_id ? <Link className="mt-3 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/tickets/${result.ticket_id}`}>Buka laporan {String(result.ticket_number)}</Link> : null}</li>)}</ul></section> : null}
    {detail.can_check ? <section className="panel mt-6 p-5 sm:p-6"><h2 className="card-title text-xl"><NotePencil aria-hidden="true" className="card-title-icon" size={20} />Catat pemeriksaan baru</h2><p className="mb-5 mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Temuan kritis otomatis membuat laporan fasilitas agar tindak lanjut dapat ditelusuri.</p><ReadinessCheckForm roomId={roomId} templates={detail.templates as never} /></section> : null}
  </div>;
}
