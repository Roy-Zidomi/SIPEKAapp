import type { Metadata } from "next";
import Link from "next/link";

import { QrCode } from "@/components/rooms/qr-code";
import { PrintButton } from "@/components/ui/print-button";
import { requirePageActor } from "@/lib/auth/actor";
import { serverEnv } from "@/lib/config/env";
import { withActorTransaction } from "@/lib/db/transaction";
import { roomQrUrl } from "@/modules/rooms/qr";

export const metadata: Metadata = { title: "Label QR ruang" };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type LabelRoom = { id: string; code: string; name: string; building_name: string };

// Printable QR labels for rooms (PRD CLS-F04). A label carries only the room's
// address; scanning it shows nothing until the person signs in.
export default async function RoomQrLabelsPage({ searchParams }: { searchParams: Promise<{ building?: string; room?: string }> }) {
  const actor = await requirePageActor(["ADMIN"]);
  const query = await searchParams;
  const buildingId = uuidPattern.test(query.building ?? "") ? query.building! : null;
  const roomId = uuidPattern.test(query.room ?? "") ? query.room! : null;
  const { buildings, rooms } = await withActorTransaction(actor, async (tx) => ({
    buildings: await tx<Array<{ id: string; name: string }>>`select id, name from app.buildings where is_active order by name`,
    rooms: buildingId || roomId ? await tx<LabelRoom[]>`
      select room.id, room.code, room.name, building.name as building_name
      from app.rooms room
      join app.buildings building on building.id = room.building_id
      where room.is_active and building.is_active
        and (${roomId}::uuid is null or room.id = ${roomId}::uuid)
        and (${buildingId}::uuid is null or building.id = ${buildingId}::uuid)
      order by building.name, room.code
      limit 200
    ` : [],
  }));
  const origin = serverEnv().APP_ORIGIN;
  return <div>
    <div className="no-print">
      <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/readiness">Kembali ke kesiapan ruang</Link>
      <p className="eyebrow mt-5">Administrasi</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Label QR ruang</h1>
      <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Tempel label di pintu atau dinding ruang. Pemindaian membuka halaman ruang: status kesiapan, fasilitas, jadwal booking, dan tombol untuk melaporkan masalah. Label hanya berisi alamat ruang; tanpa masuk ke akun, tidak ada data yang terlihat.</p>
      <form className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_auto]" method="get">
        <div><label className="form-label" htmlFor="qr-building">Gedung</label><select className="form-control" defaultValue={buildingId ?? ""} id="qr-building" name="building"><option value="">Pilih gedung</option>{buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}</select></div>
        <button className="button button-secondary self-end" type="submit">Tampilkan label</button>
      </form>
      {rooms.length ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-[var(--foreground-muted)]">{rooms.length} label siap dicetak. Gunakan kertas A4; setiap label sebaiknya selebar minimal 5 cm agar mudah dipindai.</p><PrintButton label="Cetak label" /></div> : null}
    </div>
    {rooms.length === 0
      ? <p className="panel no-print mt-4 p-6 text-sm text-[var(--foreground-muted)]">{buildingId || roomId ? "Tidak ada ruang aktif untuk pilihan ini." : "Pilih gedung untuk menampilkan label ruangnya."}</p>
      : <ul className="qr-label-grid" aria-label="Label QR">{rooms.map((room) => {
        const url = roomQrUrl(origin, room.id);
        return <li className="qr-label" key={room.id}>
          <QrCode label={`Kode QR ${room.name}`} size={132} value={url} />
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold">{room.code}</p>
            <p className="mt-1 font-semibold leading-5">{room.name}</p>
            <p className="text-xs">{room.building_name}</p>
            <p className="mt-2 text-xs leading-4">Pindai untuk melihat status ruang dan melaporkan masalah.</p>
            <p className="mt-1 break-all font-mono text-[10px] leading-3">{url}</p>
          </div>
        </li>;
      })}</ul>}
  </div>;
}
