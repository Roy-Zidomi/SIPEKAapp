"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

type TemplateItem = {
  id: string;
  code: string;
  label: string;
  description: string | null;
  is_required: boolean;
  is_critical: boolean;
  sort_order: number;
};

type ReadinessTemplate = {
  id: string;
  code: string;
  name: string;
  version: number;
  valid_for_minutes: number;
  items: TemplateItem[];
};

export function ReadinessCheckForm({ roomId, templates }: { roomId: string; templates: ReadinessTemplate[] }) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const selected = useMemo(() => templates.find((template) => template.id === templateId), [templateId, templates]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      const result = await mutateApi<{ status: string; tickets: Array<{ id: string }> }>("/api/v1/readiness/checks", {
        room_id: roomId,
        template_id: selected.id,
        summary_notes: form.get("summary_notes") || null,
        results: selected.items.map((item) => ({
          template_item_id: item.id,
          result: form.get(`result_${item.id}`),
          notes: form.get(`notes_${item.id}`) || null,
        })),
      });
      setSuccess(result.tickets.length
        ? `Pemeriksaan tersimpan. ${result.tickets.length} laporan kritis dibuat otomatis.`
        : "Pemeriksaan kesiapan berhasil disimpan.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pemeriksaan gagal disimpan.");
    } finally {
      setPending(false);
    }
  }

  if (!templates.length) {
    return <p className="alert alert-warning">Belum ada template aktif untuk ruangan ini.</p>;
  }

  return <form className="grid gap-5" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {success ? <p className="alert alert-info" role="status">{success}</p> : null}
    <div>
      <label className="form-label" htmlFor="readiness-template">Template pemeriksaan</label>
      <select className="form-control" id="readiness-template" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
        {templates.map((template) => <option key={template.id} value={template.id}>{template.name} v{template.version}</option>)}
      </select>
      <p className="mt-2 text-xs text-[var(--foreground-muted)]">Status berlaku {selected?.valid_for_minutes ?? 0} menit setelah diperiksa.</p>
    </div>
    <fieldset className="grid gap-4">
      <legend className="text-lg font-semibold">Hasil checklist</legend>
      {/* Each item is its own named group, so "Lulus", "Gagal" and the note say which item they belong to. */}
      {selected?.items.map((item) => <fieldset className="min-w-0 rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={item.id}>
        <legend className="sr-only">{item.label}</legend>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><p aria-hidden="true" className="font-semibold">{item.label}</p>{item.description ? <p className="mt-1 text-sm text-[var(--foreground-muted)]">{item.description}</p> : null}</div>
          <span className={`badge ${item.is_critical ? "badge-danger" : "badge-info"}`}>{item.is_critical ? "Kritis" : "Nonkritis"}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm"><input defaultChecked name={`result_${item.id}`} type="radio" value="PASS" /> Lulus</label>
          <label className="flex items-center gap-2 text-sm"><input name={`result_${item.id}`} type="radio" value="FAIL" /> Gagal</label>
          {!item.is_required ? <label className="flex items-center gap-2 text-sm"><input name={`result_${item.id}`} type="radio" value="NOT_APPLICABLE" /> Tidak berlaku</label> : null}
        </div>
        <label className="form-label mt-4" htmlFor={`notes_${item.id}`}>Catatan <span className="sr-only">untuk {item.label} </span>(wajib jika gagal)</label>
        <input className="form-control" id={`notes_${item.id}`} name={`notes_${item.id}`} placeholder="Jelaskan kondisi yang ditemukan" />
      </fieldset>)}
    </fieldset>
    <div>
      <label className="form-label" htmlFor="summary-notes">Catatan ringkas pemeriksaan</label>
      <textarea className="form-control min-h-24" id="summary-notes" name="summary_notes" placeholder="Opsional, jangan memasukkan data sensitif" />
    </div>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Simpan pemeriksaan"}</button>
  </form>;
}
