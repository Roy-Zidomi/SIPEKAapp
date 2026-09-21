import Link from "next/link";

import { requirePageActor } from "@/lib/auth/actor";

const guidance = {
  REPORTER: {
    eyebrow: "Ruang pelapor",
    title: "Laporkan masalah dan pantau progresnya.",
    body: "Sertakan lokasi dan gejala. Tim fasilitas akan melakukan triage sebelum menentukan pelaksana.",
    action: { href: "/app/tickets/new", label: "Buat laporan" },
  },
  COORDINATOR: {
    eyebrow: "Antrean koordinasi",
    title: "Tentukan prioritas, pelaksana, dan hasil akhir.",
    body: "RESOLVED berarti pekerjaan diajukan selesai. Ticket baru CLOSED setelah hasil Anda terima.",
    action: { href: "/app/tickets", label: "Buka antrean" },
  },
  TECHNICIAN: {
    eyebrow: "Pekerjaan aktif",
    title: "Catat progres agar serah terima tetap utuh.",
    body: "Mulai pekerjaan, rekam kendala, dan ajukan hasil uji ketika fasilitas sudah berfungsi.",
    action: { href: "/app/tickets", label: "Lihat penugasan" },
  },
  ADMIN: {
    eyebrow: "Administrasi sistem",
    title: "Jaga akun dan data induk tetap valid.",
    body: "Peran administrator tidak memiliki kewenangan triage atau verifikasi operasional secara otomatis.",
    action: { href: "/app/admin", label: "Kelola data" },
  },
} as const;

export default async function WorkspacePage() {
  const actor = await requirePageActor();
  const content = guidance[actor.role];
  return (
    <div className="grid gap-6">
      <section className="panel overflow-hidden">
        <div className="border-b border-[var(--border)] p-6 sm:p-8">
          <p className="eyebrow">{content.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-[-0.03em]">{content.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">{content.body}</p>
          <Link className="button button-primary mt-6" href={content.action.href}>{content.action.label}</Link>
        </div>
        <div className="grid gap-px bg-[var(--border)] sm:grid-cols-3">
          <div className="bg-[var(--surface)] p-5"><p className="metric-label">Status data</p><p className="mt-2 font-semibold">Langsung dari server</p></div>
          <div className="bg-[var(--surface)] p-5"><p className="metric-label">Jejak perubahan</p><p className="mt-2 font-semibold">Append-only</p></div>
          <div className="bg-[var(--surface)] p-5"><p className="metric-label">Lampiran</p><p className="mt-2 font-semibold">Bucket privat</p></div>
        </div>
      </section>
    </div>
  );
}
