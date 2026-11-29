import type { Metadata } from "next";

import { AnnouncementManager } from "@/components/announcements/announcement-manager";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { currentAnnouncements, recentAnnouncements } from "@/modules/announcements/service";

export const metadata: Metadata = { title: "Pengumuman layanan" };

export default async function AnnouncementsPage() {
  const actor = await requirePageActor();
  const canManage = actor.role === "COORDINATOR" || actor.role === "ADMIN";
  const now = new Date();
  const data = await withActorTransaction(actor, async (tx) => ({
    current: await currentAnnouncements(tx, { now }),
    recent: await recentAnnouncements(tx, { now }),
    buildings: canManage
      ? await tx<Array<{ id: string; name: string }>>`select id, name from app.buildings where is_active order by name`
      : [],
    domains: canManage
      ? await tx<Array<{ id: string; name: string }>>`select id, name from app.service_domains where is_active order by name`
      : [],
  }));

  return <div>
    <p className="eyebrow">Informasi layanan</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Pengumuman layanan</h1>
    <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">
      Gangguan yang sedang ditangani dan pemeliharaan terjadwal. Bila masalah Anda tercantum di sini, tim sudah mengetahuinya dan Anda tidak perlu melapor lagi.
    </p>
    <AnnouncementManager
      buildings={[...data.buildings]}
      canManage={canManage}
      current={data.current}
      domains={[...data.domains]}
      now={now.toISOString()}
      recent={data.recent}
      viewerRole={actor.role}
    />
  </div>;
}
