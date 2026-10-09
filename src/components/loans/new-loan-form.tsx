"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { campusLocalToIso } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";

type EquipmentType = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  max_loan_days: number;
  available_count: number;
};

export function NewLoanForm({ equipmentTypes }: { equipmentTypes: EquipmentType[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const items = equipmentTypes.map((item) => ({
      equipment_type_id: item.id,
      quantity: Number(form.get(`quantity_${item.id}`) ?? 0),
    })).filter((item) => item.quantity > 0);
    if (!items.length) {
      setError("Pilih minimal satu jenis alat.");
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const result = await mutateApi<{ id: string }>("/api/v1/loans", {
        purpose: form.get("purpose"),
        needed_from: campusLocalToIso(form.get("needed_from")),
        due_at: campusLocalToIso(form.get("due_at")),
        items,
      });
      router.push(`/app/loans/${result.id}?created=1`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Permintaan peminjaman gagal diajukan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false);
    }
  }

  return <form className="panel grid gap-5 p-5 sm:p-6" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor="loan-start">Mulai digunakan</label><input className="form-control" id="loan-start" name="needed_from" required type="datetime-local" /></div>
      <div><label className="form-label" htmlFor="loan-due">Batas pengembalian</label><input className="form-control" id="loan-due" name="due_at" required type="datetime-local" /></div>
      <p className="text-sm text-[var(--foreground-muted)] sm:col-span-2">Waktu dalam WIB (Asia/Jakarta), apa pun zona waktu perangkat Anda.</p>
    </div>
    <fieldset>
      <legend className="text-lg font-semibold">Alat yang dibutuhkan</legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{equipmentTypes.map((item) => <div className="rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={item.id}>
        <div className="flex items-start justify-between gap-3"><div><strong>{item.name}</strong><p className="mt-1 text-sm leading-6 text-[var(--foreground-muted)]">{item.description}</p></div><span className="status-chip">{item.available_count} tersedia</span></div>
        <label className="form-label mt-3" htmlFor={`loan-quantity-${item.id}`}>Jumlah<span className="sr-only"> {item.name}</span></label>
        <input className="form-control" defaultValue="0" id={`loan-quantity-${item.id}`} max={Math.max(item.available_count, 1)} min="0" name={`quantity_${item.id}`} type="number" />
        <p className="mt-2 text-xs text-[var(--foreground-muted)]">Maksimal {item.max_loan_days} hari.</p>
      </div>)}</div>
    </fieldset>
    <div><label className="form-label" htmlFor="loan-purpose">Tujuan peminjaman</label><textarea className="form-control min-h-28" id="loan-purpose" maxLength={500} minLength={5} name="purpose" required placeholder="Jelaskan kegiatan dan kebutuhan alat" /></div>
    <p className="text-sm leading-6 text-[var(--foreground-muted)]">Admin akan memilih aset fisik yang tersedia sebelum permintaan disetujui.</p>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Mengajukan..." : "Ajukan peminjaman"}</button>
  </form>;
}
