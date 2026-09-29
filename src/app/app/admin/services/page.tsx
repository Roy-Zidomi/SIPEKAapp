import { ReadinessTemplateForm } from "@/components/admin/readiness-template-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";

export default async function AdminServicesPage() {
  const actor = await requirePageActor(["ADMIN"]);
  const templates = await withActorTransaction(actor, (tx) => tx`
    select template.id, template.code, template.name, template.version,
      template.valid_for_minutes, template.is_active,
      (select count(*)::int from app.readiness_template_items item where item.template_id = template.id) as item_count,
      (select count(*)::int from app.room_readiness_templates mapping where mapping.template_id = template.id) as room_count
    from app.readiness_templates template
    order by template.name, template.version desc
  `);
  return <div className="grid gap-6">
    <div><p className="eyebrow">Administrasi layanan</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Template kesiapan ruang</h1><p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Atur checklist resmi dan hubungkan setiap temuan dengan kategori laporan fasilitas.</p></div>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Template aktif</h2></div>{templates.length ? <ul className="divide-y divide-[var(--border)]">{templates.map((template) => <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(template.id)}><div><strong>{String(template.name)}</strong><p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{String(template.code)} v{String(template.version)}</p></div><p className="text-sm text-[var(--foreground-muted)]">{String(template.item_count)} item, {String(template.room_count)} ruangan, berlaku {String(template.valid_for_minutes)} menit</p></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada template.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="text-xl font-semibold">Buat template baru</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Template yang sudah digunakan tidak dapat diubah. Buat versi baru bila checklist perlu diperbarui.</p><ReadinessTemplateForm /></section>
  </div>;
}
