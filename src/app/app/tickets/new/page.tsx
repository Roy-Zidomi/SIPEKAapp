import type { Metadata } from "next";
import { NewTicketForm } from "@/components/tickets/new-ticket-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { relatedTicket } from "@/modules/tickets/queries";

export const metadata: Metadata = { title: "Buat laporan" };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ related?: string }> }) {
  const actor = await requirePageActor(["REPORTER"]);
  const { related: relatedId } = await searchParams;
  const related = relatedId ? await withActorTransaction(actor, (tx) => relatedTicket(tx, relatedId)) : null;
  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Laporan baru</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Apa yang perlu diperbaiki?</h1>
      <p className="mb-7 mt-3 leading-7 text-[var(--foreground-muted)]">Fokus pada lokasi dan gejala. Anda tidak perlu menentukan teknisi atau kategori kerusakan.</p>
      <NewTicketForm related={related} />
    </div>
  );
}
