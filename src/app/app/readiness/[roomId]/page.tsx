import type { Metadata } from "next";
import Link from "next/link";

import { ReadinessCheckForm } from "@/components/readiness/readiness-check-form";
import { ReadinessStatusBadge } from "@/components/readiness/readiness-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { orNotFound } from "@/lib/http/page";
import { readinessRoomDetail } from "@/modules/readiness/queries";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Detail kesiapan ruang" };

export default async function ReadinessRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const actor = await requirePageActor();
  const { roomId } = await params;
  const detail = await orNotFound(withActorTransaction(actor, (tx) => readinessRoomDetail(tx, actor, roomId)));
  const room = detail.room;
  return <div>
    <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/readiness">Kembali ke daftar</Link>
    <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
      <div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{String(room.room_code)}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{String(room.room_name)}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">{String(room.building_name)}</p>{actor.role === "COORDINATOR" ? <Link className="mt-2 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/rooms/${roomId}`}>Riwayat laporan ruangan</Link> : null}</div>
      <ReadinessStatusBadge status={String(room.status)} />
    </div>
    <section className="panel mt-6 p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Status saat ini</h2>
      <dl className="detail-grid mt-5"><div><dt>Terakhir diperiksa</dt><dd>{formatDateTime(room.checked_at, "Belum tersedia")}</dd></div><div><dt>Berlaku sampai</dt><dd>{formatDateTime(room.valid_until, "Belum tersedia")}</dd></div></dl>
      {String(room.status) === "NOT_CHECKED" ? <p className="alert alert-warning mt-5">Belum ada pemeriksaan yang masih berlaku. Status ini bukan jaminan bahwa ruangan siap digunakan.</p> : null}
    </section>
    {detail.latest_check ? <section className="panel mt-6 p-5 sm:p-6"><h2 className="text-lg font-semibold">Hasil pemeriksaan internal</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Diperiksa oleh {String(detail.latest_check.checked_by_name ?? "Petugas")} pada {formatDateTime(detail.latest_check.checked_at, "Belum tersedia")}.</p>{detail.latest_check.summary_notes ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{String(detail.latest_check.summary_notes)}</p> : null}<ul className="mt-5 grid gap-3">{detail.results.map((result) => <li className="rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={String(result.id)}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{String(result.label_snapshot)}</strong><span className={`badge ${result.result === "PASS" ? "badge-success" : result.result === "FAIL" ? "badge-danger" : "badge-info"}`}>{result.result === "PASS" ? "Lulus" : result.result === "FAIL" ? "Gagal" : "Tidak berlaku"}</span></div>{result.notes ? <p className="mt-2 text-sm">{String(result.notes)}</p> : null}{result.ticket_id ? <Link className="mt-3 inline-block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/tickets/${result.ticket_id}`}>Buka laporan {String(result.ticket_number)}</Link> : null}</li>)}</ul></section> : null}
    {detail.can_check ? <section className="panel mt-6 p-5 sm:p-6"><h2 className="text-xl font-semibold">Catat pemeriksaan baru</h2><p className="mb-5 mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Temuan kritis otomatis membuat laporan fasilitas agar tindak lanjut dapat ditelusuri.</p><ReadinessCheckForm roomId={roomId} templates={detail.templates as never} /></section> : null}
  </div>;
}
