import type { Metadata } from "next";
import { NewBookingForm } from "@/components/bookings/new-booking-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { listBookableResources } from "@/modules/bookings/queries";

export const metadata: Metadata = { title: "Ajukan booking" };

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<{ resource?: string }> }) {
  const actor = await requirePageActor(["REPORTER"]);
  const { resource } = await searchParams;
  const resources = await withActorTransaction(actor, (tx) => listBookableResources(tx));
  return <div className="mx-auto max-w-3xl"><p className="eyebrow">Permintaan baru</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Booking ruang atau laboratorium</h1><p className="mb-7 mt-3 leading-7 text-[var(--foreground-muted)]">Cari slot tersedia, pilih resource, lalu jelaskan tujuan penggunaan. Admin akan memeriksa permintaan Anda.</p><NewBookingForm initialResourceId={resource} initialResources={resources as never} /></div>;
}
