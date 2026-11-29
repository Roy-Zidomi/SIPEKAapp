import type { Metadata } from "next";
import Link from "next/link";

import { NewHelpdeskForm } from "@/components/helpdesk/new-helpdesk-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { announcementPhase } from "@/modules/announcements/model";
import { currentAnnouncements } from "@/modules/announcements/service";
import { relatedTicket } from "@/modules/tickets/queries";

export const metadata: Metadata = { title: "Minta bantuan helpdesk" };

export default async function NewHelpdeskPage({ searchParams }: { searchParams: Promise<{ related?: string; room?: string }> }) {
  const actor = await requirePageActor(["REPORTER"]);
  const { related: relatedId, room } = await searchParams;
  const now = new Date();
  const { categories, rooms, related, announcements } = await withActorTransaction(actor, async (tx) => ({
    related: await relatedTicket(tx, relatedId),
    categories: await tx`
      select category.id, category.name, category.requires_location, domain.name as domain_name,
        domain.id as service_domain_id
      from app.ticket_categories category
      join app.service_domains domain on domain.id = category.service_domain_id
      where category.is_active and domain.is_active and domain.code <> 'FACILITY'
      order by domain.name, category.name
    `,
    rooms: await tx`
      select room.id, room.code, room.name, building.name as building_name, building.id as building_id
      from app.rooms room join app.buildings building on building.id = room.building_id
      where room.is_active and building.is_active order by building.name, room.name
    `,
    announcements: (await currentAnnouncements(tx, { now })).filter((item) => announcementPhase(item, now) === "ACTIVE"),
  }));
  // `room` comes from a room page or its QR code and only preselects the location.
  const initialRoomId = rooms.some((item) => item.id === room) ? room : undefined;
  return <div className="mx-auto max-w-3xl"><Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/helpdesk">← Kembali ke helpdesk</Link><p className="eyebrow mt-6">Permintaan bantuan baru</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Apa yang menghambat pembelajaran?</h1><p className="mb-7 mt-3 leading-7 text-[var(--foreground-muted)]">Pilih layanan yang paling dekat dengan kendala. Jangan pernah mengirim kata sandi, kode OTP, atau data rahasia.</p><NewHelpdeskForm announcements={announcements} categories={categories as never} initialRoomId={initialRoomId} related={related} rooms={rooms as never} /></div>;
}
