"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { getApi, mutateApi } from "@/lib/http/client";

type Option = { id: string; code: string; name: string; building_id?: string };
type ItemDraft = {
  key: string;
  code: string;
  label: string;
  ticketCategoryId: string;
  isCritical: boolean;
};

// The first item renders on the server too, so its key (used in element ids) must not be random.
function blankItem(index: number, key: string = crypto.randomUUID()): ItemDraft {
  return { key, code: `ITEM_${index}`, label: "", ticketCategoryId: "", isCritical: false };
}

export function ReadinessTemplateForm() {
  const router = useRouter();
  const [rooms, setRooms] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [items, setItems] = useState<ItemDraft[]>(() => [blankItem(1, "first")]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();

  useEffect(() => {
    Promise.all([
      getApi<{ items: Option[] }>("/api/v1/reference-data?entity=rooms"),
      getApi<{ items: Option[] }>("/api/v1/reference-data?entity=ticket-categories"),
    ]).then(([roomData, categoryData]) => {
      setRooms(roomData.items);
      setCategories(categoryData.items.filter((category) => ["MEKANIKAL", "ELEKTRIKAL", "BANGUNAN"].includes(category.code)));
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Referensi template gagal dimuat."));
  }, []);

  function updateItem(key: string, patch: Partial<ItemDraft>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      await mutateApi("/api/v1/admin/readiness/templates", {
        code: form.get("code"),
        name: form.get("name"),
        version: Number(form.get("version")),
        valid_for_minutes: Number(form.get("valid_for_minutes")),
        room_ids: form.getAll("room_ids"),
        items: items.map((item, index) => ({
          code: item.code,
          label: item.label,
          ticket_category_id: item.ticketCategoryId,
          is_required: true,
          is_critical: item.isCritical,
          sort_order: (index + 1) * 10,
        })),
      });
      setSuccess("Template kesiapan berhasil dibuat.");
      formElement.reset();
      setItems([blankItem(1)]);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Template gagal dibuat.");
    } finally {
      setPending(false);
    }
  }

  return <form className="grid gap-5" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {success ? <p className="alert alert-info" role="status">{success}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor="template-code">Kode template</label><input className="form-control" id="template-code" name="code" required placeholder="LAB_KOMPUTER" /></div>
      <div><label className="form-label" htmlFor="template-name">Nama template</label><input className="form-control" id="template-name" name="name" required placeholder="Kesiapan Laboratorium Komputer" /></div>
      <div><label className="form-label" htmlFor="template-version">Versi</label><input className="form-control" defaultValue="1" id="template-version" min="1" name="version" required type="number" /></div>
      <div><label className="form-label" htmlFor="template-validity">Masa berlaku (menit)</label><input className="form-control" defaultValue="480" id="template-validity" min="30" max="10080" name="valid_for_minutes" required type="number" /></div>
    </div>
    <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4">
      <legend className="px-1 font-semibold">Ruangan yang memakai template</legend>
      <div className="mt-2 grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">{rooms.map((room) => <label className="flex items-center gap-2 text-sm" key={room.id}><input name="room_ids" type="checkbox" value={room.id} /> {room.name} <span className="text-[var(--foreground-muted)]">({room.code})</span></label>)}</div>
    </fieldset>
    <fieldset className="grid gap-3">
      <legend className="text-lg font-semibold">Item checklist</legend>
      {items.map((item, index) => <div className="grid gap-3 rounded-[var(--radius-control)] border border-[var(--border)] p-4 sm:grid-cols-2" key={item.key}>
        <div><label className="form-label" htmlFor={`item-code-${item.key}`}>Kode item</label><input className="form-control" id={`item-code-${item.key}`} required value={item.code} onChange={(event) => updateItem(item.key, { code: event.target.value })} /></div>
        <div><label className="form-label" htmlFor={`item-label-${item.key}`}>Label pemeriksaan</label><input className="form-control" id={`item-label-${item.key}`} required value={item.label} onChange={(event) => updateItem(item.key, { label: event.target.value })} /></div>
        <div><label className="form-label" htmlFor={`item-category-${item.key}`}>Kategori laporan jika gagal</label><select className="form-control" id={`item-category-${item.key}`} required value={item.ticketCategoryId} onChange={(event) => updateItem(item.key, { ticketCategoryId: event.target.value })}><option value="">Pilih kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
        <div className="flex items-end justify-between gap-3"><label className="flex min-h-11 items-center gap-2 text-sm"><input checked={item.isCritical} type="checkbox" onChange={(event) => updateItem(item.key, { isCritical: event.target.checked })} /> Temuan kritis</label>{items.length > 1 ? <button className="button button-secondary" type="button" onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))}>Hapus item {index + 1}</button> : null}</div>
      </div>)}
      <button className="button button-secondary justify-self-start" type="button" onClick={() => setItems((current) => [...current, blankItem(current.length + 1)])}>Tambah item</button>
    </fieldset>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Buat template"}</button>
  </form>;
}
