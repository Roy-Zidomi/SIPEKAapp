import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin/admin-panel";
import { requirePageActor } from "@/lib/auth/actor";

export const metadata: Metadata = { title: "Administrasi" };

export default async function AdminPage() {
  const actor = await requirePageActor(["ADMIN"]);
  return <div><p className="eyebrow">Administrasi</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Akun dan data induk</h1><p className="mb-7 mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Kelola akses tanpa mengambil alih triage atau verifikasi operasional. Data historis dinonaktifkan, bukan dihapus.</p><AdminPanel currentUserId={actor.id} /></div>;
}
