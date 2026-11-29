import type { Metadata } from "next";
import Link from "next/link";

import { ReadinessStatusBadge } from "@/components/readiness/readiness-status-badge";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { listReadinessRooms } from "@/modules/readiness/queries";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Kesiapan ruang" };

export default async function ReadinessPage({ searchParams }: { searchParams: Promise<{ building?: string; q?: string }> }) {
  const actor = await requirePageActor();
  const query = await searchParams;
  const buildingId = /^[0-9a-f-]{36}$/i.test(query.building ?? "") ? query.building : undefined;
  const q = (query.q ?? "").trim().slice(0, 100);
  const { rooms, buildings } = await withActorTransaction(actor, async (tx) => ({
    rooms: await listReadinessRooms(tx, { buildingId, q }),
    buildings: await tx`select id, name from app.buildings where is_active order by name`,
  }));

  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">Kesiapan ruang</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Status ruang perkuliahan</h1>
        <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Status adalah hasil pemeriksaan berbatas waktu. Buka ruangan untuk melihat masa berlaku dan tindak lanjutnya.</p>
      </div>
      {actor.role === "ADMIN" ? <Link className="button button-secondary" href={buildingId ? `/app/admin/qr?building=${buildingId}` : "/app/admin/qr"}>Cetak label QR</Link> : null}
    </div>
    <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_14rem_auto]" method="get">
      <div><label className="form-label" htmlFor="readiness-search">Cari ruangan</label><input className="form-control" defaultValue={q} id="readiness-search" name="q" placeholder="Kode atau nama ruangan" /></div>
      <div><label className="form-label" htmlFor="readiness-building">Gedung</label><select className="form-control" defaultValue={buildingId ?? ""} id="readiness-building" name="building"><option value="">Semua gedung</option>{buildings.map((building) => <option key={String(building.id)} value={String(building.id)}>{String(building.name)}</option>)}</select></div>
      <button className="button button-secondary self-end" type="submit">Terapkan</button>
    </form>
    <div className="panel mt-4 overflow-hidden">
      {rooms.length === 0 ? <div className="p-10 text-center"><h2 className="font-semibold">Ruangan tidak ditemukan</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Ubah pencarian atau filter gedung.</p></div> : <ul className="divide-y divide-[var(--border)]">
        {rooms.map((room) => <li key={String(room.room_id)}><Link className="grid gap-3 p-4 hover:bg-[var(--surface-muted)] sm:grid-cols-[10rem_1fr_auto] sm:items-center" href={`/app/readiness/${room.room_id}`}>
          <div><p className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{String(room.room_code)}</p><p className="mt-1 text-xs text-[var(--foreground-muted)]">{String(room.building_name)}</p></div>
          <div><h2 className="font-semibold">{String(room.room_name)}</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{room.valid_until ? `Berlaku sampai ${formatDateTime(room.valid_until)}` : "Belum memiliki pemeriksaan aktif"}</p></div>
          <ReadinessStatusBadge status={String(room.status)} />
        </Link></li>)}
      </ul>}
    </div>
  </div>;
}
