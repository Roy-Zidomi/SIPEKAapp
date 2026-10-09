import type { Metadata } from "next";
import { ProfileClient } from "@/components/profile/profile-client";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { profileRecord, publicProfile } from "@/modules/profile/service";

export const metadata: Metadata = { title: "Profil dan keamanan" };

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const actor = await requirePageActor();
  const record = await withActorTransaction(actor, (tx) => profileRecord(tx, actor));
  const profile = await publicProfile(record);

  return (
    <div>
      <p className="eyebrow">Akun Anda</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Profil dan keamanan</h1>
      <p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">Kelola identitas yang ditampilkan pada aplikasi dan jaga akses akun tetap aman.</p>
      <ProfileClient initialProfile={profile} />
    </div>
  );
}
