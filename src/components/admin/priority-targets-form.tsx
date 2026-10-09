"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";
import { labelOf, priorityLabels } from "@/lib/labels";
import type { PriorityTarget } from "@/modules/tickets/targets";

export function PriorityTargetsForm({ targets }: { targets: PriorityTarget[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      targets: targets.map((target) => {
        const value = Number(form.get(`value_${target.priority}`));
        const hours = form.get(`unit_${target.priority}`) === "HOURS";
        return { priority: target.priority, target_hours: hours ? value : null, target_working_days: hours ? null : value };
      }),
    };
    setPending(true); setError(undefined); setNotice(undefined);
    try {
      await mutateApi("/api/v1/admin/priority-targets", body, "PUT");
      setNotice("Target waktu tersimpan. Target baru berlaku untuk laporan yang ditriage setelah ini.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Target waktu gagal disimpan.");
    } finally {
      setPending(false);
    }
  }

  return <form className="grid gap-4" onSubmit={submit}>
    <div className="grid gap-3 sm:grid-cols-2">
      {targets.map((target) => <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={target.priority}>
        <legend className="px-1 font-semibold">Prioritas {labelOf(priorityLabels, target.priority).toLowerCase()}</legend>
        <div className="mt-2 grid grid-cols-[6rem_1fr] gap-2">
          <div><label className="sr-only" htmlFor={`target-value-${target.priority}`}>Lama target</label><input className="form-control" defaultValue={target.target_hours ?? target.target_working_days ?? 1} id={`target-value-${target.priority}`} max={720} min={1} name={`value_${target.priority}`} required type="number" /></div>
          <div><label className="sr-only" htmlFor={`target-unit-${target.priority}`}>Satuan</label><select className="form-control" defaultValue={target.target_hours !== null ? "HOURS" : "WORKING_DAYS"} id={`target-unit-${target.priority}`} name={`unit_${target.priority}`}><option value="HOURS">jam</option><option value="WORKING_DAYS">hari kerja</option></select></div>
        </div>
      </fieldset>)}
    </div>
    <p className="text-sm text-[var(--foreground-muted)]">Dihitung sejak laporan dikirim. Hari kerja adalah Senin–Jumat WIB, tanpa memperhitungkan hari libur nasional. Tenggat disimpan pada setiap laporan saat triage, sehingga perubahan di sini tidak menggeser tenggat laporan yang sudah berjalan.</p>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan target waktu"}</button>
  </form>;
}
