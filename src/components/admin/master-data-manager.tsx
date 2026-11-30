"use client";

import { Buildings } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { useConfirm } from "@/components/ui/confirm-dialog";
import { getApi, mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";

type ScopeOption = { id: string; name: string };
type ReferenceOption = { id: string; code: string; name: string };
export type MasterRow = {
  id: string;
  code?: string;
  asset_code?: string;
  name: string;
  type?: string;
  is_active: boolean;
  building_name?: string;
  room_name?: string;
  category_name?: string;
  service_domain_name?: string;
  vendor_name?: string | null;
  contact_name?: string | null;
  buildings?: ScopeOption[];
  ticket_categories?: ScopeOption[];
};

type Source = "buildings" | "rooms" | "facility-categories" | "service-domains" | "vendors";
type Field =
  | { name: string; label: string; kind: "text" | "email" | "textarea"; required?: boolean; hint?: string }
  | { name: string; label: string; kind: "select"; source: Source }
  | { name: string; label: string; kind: "checkbox"; defaultChecked: boolean };

const code: Field = { name: "code", label: "Kode", kind: "text", required: true, hint: "Singkat dan unik, misalnya TULT." };
const name: Field = { name: "name", label: "Nama", kind: "text", required: true };

const entities: Array<{ value: string; label: string; singular: string; fields: Field[]; note?: string }> = [
  { value: "buildings", label: "Gedung", singular: "gedung", fields: [code, name] },
  { value: "rooms", label: "Ruangan", singular: "ruangan", fields: [{ name: "building_id", label: "Gedung", kind: "select", source: "buildings" }, code, name] },
  { value: "facility-categories", label: "Kategori fasilitas", singular: "kategori fasilitas", fields: [code, name] },
  {
    value: "facilities", label: "Fasilitas", singular: "fasilitas", fields: [
      { name: "room_id", label: "Ruangan", kind: "select", source: "rooms" },
      { name: "facility_category_id", label: "Kategori fasilitas", kind: "select", source: "facility-categories" },
      { name: "asset_code", label: "Kode aset", kind: "text", required: true }, name,
    ],
  },
  { value: "service-domains", label: "Domain layanan", singular: "domain layanan", fields: [code, name, { name: "description", label: "Deskripsi", kind: "textarea" }] },
  {
    value: "ticket-categories", label: "Kategori laporan", singular: "kategori laporan", fields: [
      { name: "service_domain_id", label: "Domain layanan", kind: "select", source: "service-domains" }, code, name,
      { name: "requires_location", label: "Pelapor wajib memilih lokasi", kind: "checkbox", defaultChecked: true },
      { name: "requires_building_scope", label: "Teknisi dibatasi per gedung", kind: "checkbox", defaultChecked: true },
    ],
  },
  {
    value: "vendors", label: "Vendor", singular: "vendor", fields: [
      code, name, { name: "contact_name", label: "Nama kontak", kind: "text" }, { name: "phone", label: "Telepon", kind: "text" },
      { name: "email", label: "Email", kind: "email" }, { name: "service_description", label: "Layanan", kind: "textarea" },
    ],
  },
  {
    value: "technicians", label: "Teknisi", singular: "teknisi vendor", fields: [
      { name: "name", label: "Nama teknisi", kind: "text", required: true },
      { name: "vendor_id", label: "Vendor", kind: "select", source: "vendors" },
      { name: "specialty", label: "Keahlian", kind: "text" },
    ],
    note: "Teknisi internal dibuat otomatis saat Anda membuat akun dengan peran Teknisi. Formulir ini untuk teknisi dari vendor.",
  },
];

function detailOf(item: MasterRow) {
  if (item.type === "INTERNAL") return `Internal · Gedung: ${item.buildings?.map((entry) => entry.name).join(", ") || "belum diatur"} · Bidang: ${item.ticket_categories?.map((entry) => entry.name).join(", ") || "belum diatur"}`;
  if (item.type === "EXTERNAL") return `Vendor ${item.vendor_name ?? "-"}`;
  return [item.building_name, item.room_name, item.category_name, item.service_domain_name, item.contact_name].filter(Boolean).join(" · ");
}

function CheckboxGroup({ legend, name: fieldName, options, defaults }: { legend: string; name: string; options: ReferenceOption[]; defaults?: string[] }) {
  return <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4">
    <legend className="px-1 text-sm font-semibold">{legend}</legend>
    <div className="mt-1 grid gap-2 sm:grid-cols-2">
      {options.map((option) => <label className="flex items-center gap-2 text-sm" key={option.id}>
        <input defaultChecked={defaults?.includes(option.id)} name={fieldName} type="checkbox" value={option.id} />
        <span>{option.name}</span>
      </label>)}
    </div>
  </fieldset>;
}

function TechnicianScopeEditor({ item, buildings, categories, onSaved, onError }: {
  item: MasterRow;
  buildings: ReferenceOption[];
  categories: ReferenceOption[];
  onSaved: () => Promise<void>;
  onError: (message: string | undefined) => void;
}) {
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    onError(undefined);
    try {
      await mutateApi(`/api/v1/admin/master-data/technicians/${item.id}`, {
        building_ids: form.getAll("scope_building_ids"),
        ticket_category_ids: form.getAll("scope_category_ids"),
        reason: "Cakupan teknisi diperbarui melalui panel admin",
      }, "PATCH");
      await onSaved();
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "Cakupan teknisi gagal disimpan.");
    } finally {
      setPending(false);
    }
  }

  return <details className="mt-3">
    <summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Atur gedung &amp; bidang</summary>
    <form className="mt-3 grid gap-3" onSubmit={save}>
      <CheckboxGroup legend="Gedung kerja" name="scope_building_ids" options={buildings} defaults={item.buildings?.map((entry) => entry.id)} />
      <CheckboxGroup legend="Bidang penanganan" name="scope_category_ids" options={categories} defaults={item.ticket_categories?.map((entry) => entry.id)} />
      <button className="button button-secondary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan cakupan"}</button>
    </form>
  </details>;
}

function bodyFrom(form: FormData, fields: Field[]) {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === "checkbox") { body[field.name] = form.get(field.name) === "on"; continue; }
    const value = String(form.get(field.name) ?? "").trim();
    if (value) body[field.name] = value;
    else if (field.kind !== "select" && !("required" in field && field.required)) body[field.name] = null;
  }
  return body;
}

/** Lists, creates, renames and (de)activates the master data the Admin owns. Nothing is deleted. */
export function MasterDataManager({ buildings, categories, revision }: {
  buildings: ReferenceOption[];
  categories: ReferenceOption[];
  /** Changes when the parent created or changed records shown here, such as a technician account. */
  revision: number;
}) {
  const [confirm, confirmDialog] = useConfirm();
  const [entity, setEntity] = useState("buildings");
  const [rows, setRows] = useState<MasterRow[]>([]);
  const [sources, setSources] = useState<Partial<Record<Source, MasterRow[]>>>({});
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const spec = entities.find((item) => item.value === entity) ?? entities[0];

  const load = useCallback((selected: string) =>
    getApi<{ items: MasterRow[] }>(`/api/v1/admin/master-data/${selected}`).then((data) => setRows(data.items)), []);

  useEffect(() => {
    load(entity).catch((caught) => setError(caught instanceof Error ? caught.message : "Data induk gagal dimuat."));
  }, [entity, load, revision]);

  useEffect(() => {
    const needed = spec.fields.flatMap((field) => field.kind === "select" ? [field.source] : []);
    for (const source of needed) {
      getApi<{ items: MasterRow[] }>(`/api/v1/admin/master-data/${source}`)
        .then((data) => setSources((current) => ({ ...current, [source]: data.items.filter((item) => item.is_active) })))
        .catch((caught) => setError(caught instanceof Error ? caught.message : "Pilihan formulir gagal dimuat."));
    }
  }, [spec]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((item) => [item.name, item.code, item.asset_code, detailOf(item)].some((value) => value?.toLowerCase().includes(needle)));
  }, [rows, query]);

  async function act(run: () => Promise<unknown>, success: string, form?: HTMLFormElement) {
    setPending(true); setError(undefined); setNotice(undefined);
    try {
      await run();
      setNotice(success);
      await load(entity);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Perubahan data induk gagal disimpan.");
      showFieldErrors(form, caught);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = bodyFrom(new FormData(formElement), spec.fields);
    if (entity === "technicians") body.type = "EXTERNAL";
    if (await act(() => mutateApi(`/api/v1/admin/master-data/${entity}`, body), `${spec.label} berhasil ditambahkan.`, formElement)) formElement.reset();
  }

  async function rename(event: FormEvent<HTMLFormElement>, item: MasterRow) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (await act(() => mutateApi(`/api/v1/admin/master-data/${entity}/${item.id}`, { name: value, reason: "Nama diperbarui melalui panel admin" }, "PATCH"), "Nama berhasil diperbarui.")) setRenaming(undefined);
  }

  async function toggle(item: MasterRow) {
    if (item.is_active && !(await confirm({
      title: `Nonaktifkan ${item.name}?`,
      body: "Data ini tidak lagi dapat dipilih untuk laporan atau permintaan baru. Laporan dan riwayat yang sudah ada tetap berjalan.",
      confirmLabel: "Nonaktifkan",
      tone: "danger",
    }))) return;
    await act(() => mutateApi(`/api/v1/admin/master-data/${entity}/${item.id}`, {
      is_active: !item.is_active,
      reason: item.is_active ? "Dinonaktifkan melalui panel admin" : "Diaktifkan melalui panel admin",
    }, "PATCH"), item.is_active ? `${item.name} dinonaktifkan.` : `${item.name} diaktifkan kembali.`);
  }

  return <section className="panel overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-5">
      <div><h2 className="card-title text-xl"><Buildings aria-hidden="true" className="card-title-icon" size={20} />Data induk</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Data tidak dihapus, hanya dinonaktifkan. Setiap perubahan dicatat dalam audit sistem.</p></div>
      <div><label className="sr-only" htmlFor="master-entity">Jenis data induk</label><select className="form-control max-w-56" id="master-entity" value={entity} onChange={(event) => { setRows([]); setEntity(event.target.value); setQuery(""); setRenaming(undefined); setNotice(undefined); }}>{entities.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></div>
    </div>

    <details className="border-b border-[var(--border)] p-5">
      <summary className="cursor-pointer font-semibold text-[var(--accent-strong)]">Tambah {spec.singular}</summary>
      {spec.note ? <p className="mt-3 text-sm text-[var(--foreground-muted)]">{spec.note}</p> : null}
      <form className="mt-4 grid gap-4 sm:grid-cols-2" key={entity} onSubmit={create}>
        {spec.fields.map((field) => {
          const id = `master-${entity}-${field.name}`;
          if (field.kind === "checkbox") return <label className="flex items-center gap-2 text-sm sm:col-span-2" key={field.name}><input defaultChecked={field.defaultChecked} name={field.name} type="checkbox" /> {field.label}</label>;
          if (field.kind === "select") return <div key={field.name}><label className="form-label" htmlFor={id}>{field.label}</label><select className="form-control" id={id} name={field.name} required><option value="">Pilih {field.label.toLowerCase()}</option>{(sources[field.source] ?? []).map((option) => <option key={option.id} value={option.id}>{option.name}{option.code ? ` (${option.code})` : ""}</option>)}</select></div>;
          if (field.kind === "textarea") return <div className="sm:col-span-2" key={field.name}><label className="form-label" htmlFor={id}>{field.label}</label><textarea className="form-control min-h-20" id={id} maxLength={3000} name={field.name} /></div>;
          return <div key={field.name}><label className="form-label" htmlFor={id}>{field.label}{field.required ? null : <span className="font-normal text-[var(--foreground-muted)]"> (opsional)</span>}</label><input aria-describedby={field.hint ? `${id}-hint` : undefined} className="form-control" id={id} maxLength={160} name={field.name} required={field.required} type={field.kind === "email" ? "email" : "text"} />{field.hint ? <p className="mt-1 text-xs text-[var(--foreground-muted)]" id={`${id}-hint`}>{field.hint}</p> : null}</div>;
        })}
        <div className="sm:col-span-2"><button className="button button-primary" disabled={pending} type="submit">{pending ? "Menyimpan…" : `Tambah ${spec.singular}`}</button></div>
      </form>
    </details>

    <div className="grid gap-3 border-b border-[var(--border)] p-5">
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
      <div><label className="sr-only" htmlFor="master-search">Cari {spec.label.toLowerCase()}</label><input className="form-control" id="master-search" onChange={(event) => setQuery(event.target.value)} placeholder={`Cari ${spec.label.toLowerCase()} berdasarkan nama atau kode`} type="search" value={query} /></div>
      <p className="text-sm text-[var(--foreground-muted)]">{visible.length} dari {rows.length} data · {rows.filter((item) => item.is_active).length} aktif</p>
    </div>

    {visible.length ? <ul className="divide-y divide-[var(--border)]">{visible.map((item) => <li className="p-4" key={item.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><strong>{item.name}</strong><span className={`badge ${item.is_active ? "badge-success" : "badge-danger"}`}>{item.is_active ? "Aktif" : "Nonaktif"}</span></div>
          <p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{item.code ?? item.asset_code ?? (item.type === "INTERNAL" ? "Teknisi internal" : "Teknisi vendor")}</p>
          {detailOf(item) ? <p className="mt-1 text-sm text-[var(--foreground-muted)]">{detailOf(item)}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => setRenaming(renaming === item.id ? undefined : item.id)}>Ubah nama</button>
          <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => void toggle(item)}>{item.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
        </div>
      </div>
      {renaming === item.id ? <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => void rename(event, item)}>
        <div className="min-w-56 flex-1"><label className="form-label" htmlFor={`rename-${item.id}`}>Nama baru</label><input className="form-control" defaultValue={item.name} id={`rename-${item.id}`} maxLength={160} minLength={2} name="name" required /></div>
        <button className="button button-primary" disabled={pending} type="submit">Simpan</button>
        <button className="button button-secondary" type="button" onClick={() => setRenaming(undefined)}>Batal</button>
      </form> : null}
      {entity === "technicians" && item.type === "INTERNAL" ? <TechnicianScopeEditor item={item} buildings={buildings} categories={categories} onSaved={() => load("technicians")} onError={setError} /> : null}
    </li>)}</ul> : <p className="p-6 text-sm text-[var(--foreground-muted)]">{rows.length ? "Tidak ada data yang cocok dengan pencarian." : "Belum ada data."}</p>}
    {confirmDialog}
  </section>;
}
