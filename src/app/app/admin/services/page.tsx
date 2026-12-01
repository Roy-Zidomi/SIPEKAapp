import {
  CalendarBlank, CalendarPlus, DoorOpen, ListChecks, ListPlus, Package, PlusCircle, SealCheck, Timer, Toolbox,
} from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { ActivationToggle } from "@/components/admin/activation-toggle";
import { AssetStatusActions } from "@/components/admin/asset-status-actions";
import { PriorityTargetsForm } from "@/components/admin/priority-targets-form";
import { ReadinessTemplateForm } from "@/components/admin/readiness-template-form";
import { ServiceHolidays } from "@/components/admin/service-holidays";
import { VerificationRuleForm } from "@/components/admin/verification-rule-form";
import { BookableResourceForm } from "@/components/admin/bookable-resource-form";
import { EquipmentCatalogForms } from "@/components/admin/equipment-catalog-forms";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { assetConditionLabels, assetStatusLabels, labelOf, ticketStatusLabels } from "@/lib/labels";
import { holidayWindow, listPriorityTargets, listServiceHolidays } from "@/modules/tickets/target-settings";
import { verificationRule } from "@/modules/tickets/verification-rule";

const assetStatusBadges: Record<string, string> = {
  AVAILABLE: "badge-success",
  RESERVED: "badge-info",
  ON_LOAN: "badge-info",
  MAINTENANCE: "badge-warning",
  RETIRED: "badge-danger",
};

export const metadata: Metadata = { title: "Layanan dan katalog" };

function ActiveBadge({ active }: { active: unknown }) {
  return <span className={`badge ${active ? "badge-success" : "badge-danger"}`}>{active ? "Aktif" : "Nonaktif"}</span>;
}

export default async function AdminServicesPage() {
  const actor = await requirePageActor(["ADMIN"]);
  const holidayRange = holidayWindow();
  const { targets, holidays, rule, templates, rooms, features, resources, equipmentTypes, equipmentAssets, facilityCategories } = await withActorTransaction(actor, async (tx) => ({
    targets: await listPriorityTargets(tx),
    holidays: await listServiceHolidays(tx, holidayRange.earliest),
    rule: await verificationRule(tx),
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
        room.name as room_name, building.name as building_name, resource.is_active,
        (
          select count(*)::int from app.bookings booking
          where booking.resource_id = resource.id and booking.status in ('PENDING_APPROVAL', 'APPROVED')
            and booking.starts_at > clock_timestamp()
        ) as upcoming_count,
        (
          select count(*)::int from app.resource_blackouts blackout
          where blackout.resource_id = resource.id and blackout.ends_at > clock_timestamp()
        ) as active_blackout_count
      from app.bookable_resources resource
      join app.rooms room on room.id = resource.room_id
      join app.buildings building on building.id = room.building_id
      order by resource.is_active desc, building.name, resource.name
    `,
    equipmentTypes: await tx`
      select equipment_type.id, equipment_type.code, equipment_type.name, equipment_type.max_loan_days, equipment_type.is_active,
        count(asset.id) filter (where asset.is_active)::int as asset_count,
        count(asset.id) filter (where asset.is_active and asset.status = 'AVAILABLE')::int as available_count
      from app.equipment_types equipment_type
      left join app.equipment_assets asset on asset.equipment_type_id = equipment_type.id
      group by equipment_type.id
      order by equipment_type.is_active desc, equipment_type.name
    `,
    equipmentAssets: await tx`
      select asset.id, asset.asset_code, asset.name, asset.condition, asset.status,
        equipment_type.name as equipment_type_name, room.name as room_name, building.name as building_name,
        repair.id as repair_ticket_id, repair.ticket_number as repair_ticket_number, repair.status as repair_ticket_status
      from app.equipment_assets asset
      join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
      join app.rooms room on room.id = asset.home_room_id
      join app.buildings building on building.id = room.building_id
      left join lateral (
        select ticket.id, ticket.ticket_number, ticket.status
        from app.loan_issue_tickets issue
        join app.tickets ticket on ticket.id = issue.ticket_id
        where issue.asset_id = asset.id
        order by issue.created_at desc
        limit 1
      ) repair on asset.status = 'MAINTENANCE'
      order by asset.status = 'RETIRED', asset.status <> 'MAINTENANCE', equipment_type.name, asset.asset_code
    `,
    facilityCategories: await tx`
      select category.id, category.code, category.name from app.ticket_categories category
      join app.service_domains domain on domain.id = category.service_domain_id
      where category.is_active and domain.code = 'FACILITY' order by category.name
    `,
  }));
  const activeTypes = equipmentTypes.filter((type) => type.is_active);
  const inServiceAssets = equipmentAssets.filter((asset) => asset.status !== "RETIRED");
  const retiredAssets = equipmentAssets.filter((asset) => asset.status === "RETIRED");
  const maintenanceCount = equipmentAssets.filter((asset) => asset.status === "MAINTENANCE").length;
  const upcomingHolidays = holidays.filter((holiday) => holiday.holiday_date >= holidayRange.today);
  const pastHolidays = holidays.filter((holiday) => holiday.holiday_date < holidayRange.today).reverse();

  return <div className="grid gap-6">
    <div>
      <p className="eyebrow">Administrasi layanan</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Layanan dan katalog</h1>
      <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Atur target waktu penyelesaian, hari libur, aturan verifikasi hasil vendor, checklist kesiapan ruang, ruang yang dapat dipesan, dan inventaris alat pinjaman. Katalog tidak dihapus; nonaktifkan bila tidak lagi dipakai.</p>
      <nav aria-label="Bagian halaman" className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
        <a className="status-chip" href="#target">Target waktu</a>
        <a className="status-chip" href="#libur">Hari libur</a>
        <a className="status-chip" href="#verifikasi">Verifikasi vendor</a>
        <a className="status-chip" href="#kesiapan">Kesiapan ruang</a>
        <a className="status-chip" href="#booking">Ruang booking</a>
        <a className="status-chip" href="#alat">Alat pinjaman{maintenanceCount ? ` · ${maintenanceCount} perawatan` : ""}</a>
      </nav>
    </div>

    <section className="panel scroll-mt-6 p-5 sm:p-6" id="target"><h2 className="card-title text-xl"><Timer aria-hidden="true" className="card-title-icon" size={20} />Target waktu penyelesaian</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Pelapor melihat target ini pada progres laporannya, dan Koordinator memantau laporan yang mendekati atau melewati batas.</p><PriorityTargetsForm targets={targets} /></section>
    <section className="panel scroll-mt-6 p-5 sm:p-6" id="libur"><h2 className="card-title text-xl"><CalendarBlank aria-hidden="true" className="card-title-icon" size={20} />Hari libur layanan</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Target dalam hari kerja melewati tanggal-tanggal ini selain Sabtu dan Minggu, misalnya libur nasional, cuti bersama, atau libur kampus. Hari libur berlaku untuk tenggat yang dihitung setelah disimpan; tenggat laporan yang sudah berjalan tidak bergeser.</p><ServiceHolidays earliest={holidayRange.earliest} latest={holidayRange.latest} past={pastHolidays} upcoming={upcomingHolidays} /></section>
    <section className="panel scroll-mt-6 p-5 sm:p-6" id="verifikasi"><h2 className="card-title text-xl"><SealCheck aria-hidden="true" className="card-title-icon" size={20} />Verifikasi hasil vendor</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Vendor tidak memiliki akun, sehingga Koordinator yang mencatat pekerjaan dan hasilnya. Aktifkan aturan ini bila hasil tersebut harus diperiksa oleh Koordinator yang berbeda.</p><VerificationRuleForm activeCoordinators={rule.active_coordinators} enabled={rule.separate_result_verifier} /></section>

    <section className="panel overflow-hidden scroll-mt-6" id="kesiapan"><div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><ListChecks aria-hidden="true" className="card-title-icon" size={20} />Template kesiapan ruang</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Setiap temuan checklist terhubung dengan kategori laporan fasilitas.</p></div>{templates.length ? <ul className="divide-y divide-[var(--border)]">{templates.map((template) => <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(template.id)}><div><strong>{String(template.name)}</strong><p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{String(template.code)} v{String(template.version)}</p></div><p className="text-sm text-[var(--foreground-muted)]">{String(template.item_count)} item, {String(template.room_count)} ruangan, berlaku {String(template.valid_for_minutes)} menit</p></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada template.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="card-title text-xl"><ListPlus aria-hidden="true" className="card-title-icon" size={20} />Buat template baru</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Template yang sudah digunakan tidak dapat diubah. Buat versi baru bila checklist perlu diperbarui.</p><ReadinessTemplateForm /></section>

    <section className="panel overflow-hidden scroll-mt-6" id="booking"><div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><DoorOpen aria-hidden="true" className="card-title-icon" size={20} />Ruang yang dapat dipesan</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Ruang nonaktif tidak muncul di katalog booking. Booking yang sudah ada tetap berlaku.</p></div>{resources.length ? <ul className="divide-y divide-[var(--border)]">{resources.map((resource) => <li className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(resource.id)}><div><div className="flex flex-wrap items-center gap-2"><strong>{String(resource.name)}</strong><ActiveBadge active={resource.is_active} /></div><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(resource.building_name)} · {String(resource.room_name)} · kapasitas {String(resource.capacity)} · <span className="font-mono text-xs">{String(resource.code)}</span></p>{Number(resource.upcoming_count) ? <p className="mt-1 text-sm">{String(resource.upcoming_count)} booking mendatang menunggu atau sudah disetujui. <Link className="font-semibold text-[var(--accent-strong)]" href="/app/bookings">Lihat booking</Link></p> : null}{Number(resource.active_blackout_count) ? <p className="mt-1 text-sm"><span className="badge badge-warning">{String(resource.active_blackout_count)} penutupan berlaku/dijadwalkan</span></p> : null}</div><div className="flex flex-wrap items-start gap-2 sm:justify-end"><Link className="button button-secondary button-compact" href={`/app/admin/services/resources/${String(resource.id)}`}>Kelola aturan &amp; penutupan</Link><ActivationToggle deactivateEffect={Number(resource.upcoming_count) ? `Ruang tidak dapat dipesan lagi. ${String(resource.upcoming_count)} booking mendatang tetap berlaku; batalkan satu per satu bila ruang tidak dapat dipakai.` : "Ruang tidak dapat dipesan lagi sampai diaktifkan kembali."} endpoint={`/api/v1/admin/bookable-resources/${String(resource.id)}`} isActive={Boolean(resource.is_active)} name={String(resource.name)} /></div></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada ruang yang dapat dipesan.</p>}</section>
    <section className="panel p-5 sm:p-6"><h2 className="card-title text-xl"><CalendarPlus aria-hidden="true" className="card-title-icon" size={20} />Tambah ruang booking</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Jam operasional awal Senin-Sabtu pukul 07.00-21.00 WIB. Jam, batas pembatalan, jendela check-in, dan penutupan jadwal dapat diatur setelah ruang dibuat.</p><BookableResourceForm rooms={rooms as never} features={features as never} /></section>

    <section className="panel overflow-hidden scroll-mt-6" id="alat"><div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><Package aria-hidden="true" className="card-title-icon" size={20} />Jenis alat</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Jenis nonaktif tidak dapat diminta pada peminjaman baru.</p></div>{equipmentTypes.length ? <ul className="divide-y divide-[var(--border)]">{equipmentTypes.map((type) => <li className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center" key={String(type.id)}><div><div className="flex flex-wrap items-center gap-2"><strong>{String(type.name)}</strong><ActiveBadge active={type.is_active} /></div><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(type.available_count)} dari {String(type.asset_count)} aset tersedia · maksimal {String(type.max_loan_days)} hari · <span className="font-mono text-xs">{String(type.code)}</span></p></div><ActivationToggle deactivateEffect="Jenis alat ini tidak dapat diminta lagi. Peminjaman yang sedang berjalan tidak terpengaruh." endpoint={`/api/v1/admin/equipment-types/${String(type.id)}`} isActive={Boolean(type.is_active)} name={String(type.name)} /></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada jenis alat.</p>}</section>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="card-title text-xl"><Toolbox aria-hidden="true" className="card-title-icon" size={20} />Inventaris alat pinjaman</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Aset yang kembali rusak masuk perawatan. Setelah diperbaiki dan diperiksa, tandai siap dipinjam.</p></div>{inServiceAssets.length ? <ul className="divide-y divide-[var(--border)]">{inServiceAssets.map((asset) => <li className="grid gap-3 p-4 lg:grid-cols-[1fr_auto] lg:items-center" key={String(asset.id)}><div><div className="flex flex-wrap items-center gap-2"><strong>{String(asset.asset_code)} — {String(asset.name)}</strong><span className={`badge ${assetStatusBadges[String(asset.status)] ?? "badge-info"}`}>{labelOf(assetStatusLabels, asset.status)}</span></div><p className="mt-1 text-sm text-[var(--foreground-muted)]">{String(asset.equipment_type_name)} · {String(asset.building_name)} / {String(asset.room_name)} · Kondisi {labelOf(assetConditionLabels, asset.condition).toLowerCase()}</p>{asset.repair_ticket_id ? <p className="mt-1 text-sm">Laporan perbaikan <Link className="font-semibold text-[var(--accent-strong)]" href={`/app/tickets/${String(asset.repair_ticket_id)}`}>{String(asset.repair_ticket_number)}</Link>: {labelOf(ticketStatusLabels, asset.repair_ticket_status)}{asset.repair_ticket_status === "CLOSED" ? " — aset dapat diperiksa lalu ditandai siap dipinjam." : ""}</p> : null}</div><AssetStatusActions assetCode={String(asset.asset_code)} assetId={String(asset.id)} status={String(asset.status)} /></li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Belum ada aset aktif.</p>}{retiredAssets.length ? <details className="border-t border-[var(--border)] p-5"><summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Aset dihapuskan ({retiredAssets.length})</summary><ul className="mt-3 grid gap-2 text-sm text-[var(--foreground-muted)]">{retiredAssets.map((asset) => <li key={String(asset.id)}><span className="font-mono text-xs">{String(asset.asset_code)}</span> — {String(asset.name)} · {String(asset.equipment_type_name)}</li>)}</ul></details> : null}</section>
    <section className="panel p-5 sm:p-6"><h2 className="card-title text-xl"><PlusCircle aria-hidden="true" className="card-title-icon" size={20} />Tambah jenis atau aset</h2><p className="mb-5 mt-2 text-sm text-[var(--foreground-muted)]">Kategori kerusakan dipakai saat sistem membuat laporan otomatis dari alat yang kembali rusak.</p><EquipmentCatalogForms categories={facilityCategories as never} equipmentTypes={activeTypes as never} rooms={rooms as never} /></section>
  </div>;
}
