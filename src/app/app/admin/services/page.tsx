import type { Metadata } from "next";
import { ReadinessTemplateForm } from "@/components/admin/readiness-template-form";
import { BookableResourceForm } from "@/components/admin/bookable-resource-form";
import { EquipmentCatalogForms } from "@/components/admin/equipment-catalog-forms";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { assetConditionLabels, assetStatusLabels, labelOf } from "@/lib/labels";

export const metadata: Metadata = { title: "Layanan dan katalog" };

export default async function AdminServicesPage() {
  const actor = await requirePageActor(["ADMIN"]);
  const { templates, rooms, features, resources, equipmentTypes, equipmentAssets, facilityCategories } = await withActorTransaction(actor, async (tx) => ({
    templates: await tx`
      select template.id, template.code, template.name, template.version,
        template.valid_for_minutes, template.is_active,
        (select count(*)::int from app.readiness_template_items item where item.template_id = template.id) as item_count,
        (select count(*)::int from app.room_readiness_templates mapping where mapping.template_id = template.id) as room_count
      from app.readiness_templates template
      order by template.name, template.version desc
    `,
    rooms: await tx`select id, code, name from app.rooms where is_active order by name`,
    features: await tx`select id, code, name from app.resource_features where is_active order by name`,
    resources: await tx`
      select resource.id, resource.code, resource.name, resource.resource_type, resource.capacity,
        room.name as room_name, building.name as building_name, resource.is_active
      from app.bookable_resources resource
      join app.rooms room on room.id = resource.room_id
      join app.buildings building on building.id = room.building_id
      order by building.name, resource.name
    `,
    equipmentTypes: await tx`select id, code, name, max_loan_days from app.equipment_types order by name`,
    equipmentAssets: await tx`
      select asset.id, asset.asset_code, asset.name, asset.condition, asset.status,
        equipment_type.name as equipment_type_name, room.name as room_name, building.name as building_name
      from app.equipment_assets asset
      join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
      join app.rooms room on room.id = asset.home_room_id
      join app.buildings building on building.id = room.building_id
      order by equipment_type.name, asset.asset_code
    `,
    facilityCategories: await tx`
      select category.id, category.code, category.name from app.ticket_categories category
      join app.service_domains domain on domain.id = category.service_domain_id
      where category.is_active and domain.code = 'FACILITY' order by category.name
    `,
  }));
  return <div className="grid gap-6">
    <div><p className="eyebrow">Administrasi layanan</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Template kesiapan ruang</h1><p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Atur checklist resmi dan hubungkan setiap temuan dengan kategori laporan fasilitas.</p></div>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Template aktif</h2></div>{templates.length ? <ul className="divide-y divide-[var(--border)]">{templates.map((template) => <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(template.id)}><div><strong>{String(template.name)}</strong><p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{String(template.code)} v{String(template.version)}</p></div><p className="text-sm text-[var(--foreground-muted)]">{String(template.item_count)} item, {String(template.room_count)} ruangan, berlaku {String(template.valid_for_minutes)} menit</p></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada template.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="text-xl font-semibold">Buat template baru</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Template yang sudah digunakan tidak dapat diubah. Buat versi baru bila checklist perlu diperbarui.</p><ReadinessTemplateForm /></section>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Resource yang dapat dipesan</h2></div>{resources.length ? <ul className="divide-y divide-[var(--border)]">{resources.map((resource) => <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(resource.id)}><div><strong>{String(resource.name)}</strong><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(resource.building_name)} - {String(resource.room_name)}</p></div><p className="font-mono text-xs text-[var(--foreground-muted)]">{String(resource.code)} - kapasitas {String(resource.capacity)}</p></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada resource booking.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="text-xl font-semibold">Tambah resource booking</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Jam operasional awal Senin-Sabtu pukul 07.00-21.00.</p><BookableResourceForm rooms={rooms as never} features={features as never} /></section>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Inventaris alat pinjaman</h2></div>{equipmentAssets.length ? <ul className="divide-y divide-[var(--border)]">{equipmentAssets.map((asset) => <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(asset.id)}><div><strong>{String(asset.asset_code)} — {String(asset.name)}</strong><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(asset.equipment_type_name)} · {String(asset.building_name)} / {String(asset.room_name)}</p></div><span className="status-chip">{labelOf(assetStatusLabels, asset.status)} · {labelOf(assetConditionLabels, asset.condition)}</span></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada aset.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="text-xl font-semibold">Kelola katalog alat</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Kategori kerusakan dipakai saat sistem membuat laporan otomatis dari alat yang kembali rusak.</p><EquipmentCatalogForms categories={facilityCategories as never} equipmentTypes={equipmentTypes as never} rooms={rooms as never} /></section>
  </div>;
}
