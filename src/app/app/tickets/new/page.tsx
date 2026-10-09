import type { Metadata } from "next";
import { NewTicketForm } from "@/components/tickets/new-ticket-form";
import { requirePageActor } from "@/lib/auth/actor";

export const metadata: Metadata = { title: "Buat laporan" };

export default async function NewTicketPage() {
  await requirePageActor(["REPORTER"]);
  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">Laporan baru</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Apa yang perlu diperbaiki?</h1>
      <p className="mb-7 mt-3 leading-7 text-[var(--foreground-muted)]">Fokus pada lokasi dan gejala. Anda tidak perlu menentukan teknisi atau kategori kerusakan.</p>
      <NewTicketForm />
    </div>
  );
}
