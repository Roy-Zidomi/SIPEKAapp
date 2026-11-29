import type { Metadata } from "next";
import { NewTicketForm } from "@/components/tickets/new-ticket-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { activeRoomLocation } from "@/modules/rooms/overview";
import { relatedTicket } from "@/modules/tickets/queries";

export const metadata: Metadata = { title: "Buat laporan" };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ related?: string; room?: string }> }) {
  const actor = await requirePageActor(["REPORTER"]);
  const { related: relatedId, room } = await searchParams;
  // `room` comes from a room page or its QR code and only preselects the location.
  const { related, location } = await withActorTransaction(actor, async (tx) => ({
    related: relatedId ? await relatedTicket(tx, relatedId) : null,
    location: await activeRoomLocation(tx, room),
  }));
  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Laporan baru</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Apa yang perlu diperbaiki?</h1>
      <p className="mb-7 mt-3 leading-7 text-[var(--foreground-muted)]">Fokus pada lokasi dan gejala. Anda tidak perlu menentukan teknisi atau kategori kerusakan.</p>
      <NewTicketForm initialLocation={location} related={related} />
    </div>
  );
}
