import type { Metadata } from "next";
import Link from "next/link";

import { ResourceScheduleViewer } from "@/components/bookings/resource-schedule-viewer";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { listBookableResources } from "@/modules/bookings/queries";

export const metadata: Metadata = { title: "Jadwal ruang" };

export default async function BookingCalendarPage({ searchParams }: { searchParams: Promise<{ resource?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "ADMIN"]);
  const { resource } = await searchParams;
  const resources = await withActorTransaction(actor, (tx) => listBookableResources(tx));
  return <div className="grid gap-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/bookings">Kembali ke booking</Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Jadwal ruang</h1>
        <p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">Lihat slot yang sudah terisi atau masih menunggu persetujuan per minggu. Detail pemesan lain tidak ditampilkan.</p>
      </div>
      {actor.role === "REPORTER" ? <Link className="button button-primary" href={resource ? `/app/bookings/new?resource=${encodeURIComponent(resource)}` : "/app/bookings/new"}>Ajukan booking</Link> : null}
    </div>
    <ResourceScheduleViewer initialResourceId={resource} resources={resources as never} />
  </div>;
}
