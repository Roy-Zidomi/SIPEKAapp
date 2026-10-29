"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";

type Policy = {
  id: string;
  name: string;
  resource_type: string;
  description: string | null;
  capacity: number;
  min_duration_minutes: number;
  max_duration_minutes: number;
  lead_time_minutes: number;
  cancellation_cutoff_minutes: number;
  check_in_before_minutes: number;
  check_in_after_minutes: number;
  revision: string;
};
type Hours = { day_of_week: number; opens_at: string; closes_at: string; is_active: boolean };
type Feature = { id: string; name: string; selected: boolean };

// Campus week order; day_of_week follows PostgreSQL, where 0 is Sunday.
const weekDays = [
  { day: 1, label: "Senin" }, { day: 2, label: "Selasa" }, { day: 3, label: "Rabu" }, { day: 4, label: "Kamis" },
  { day: 5, label: "Jumat" }, { day: 6, label: "Sabtu" }, { day: 0, label: "Minggu" },
];

const numberFields = [
  { name: "capacity", label: "Kapasitas (orang)", min: 1, max: 1000 },
  { name: "lead_time_minutes", label: "Diajukan paling lambat (menit sebelum mulai)", min: 0, max: 43200 },
  { name: "min_duration_minutes", label: "Durasi minimum (menit)", min: 15, max: 1440 },
  { name: "max_duration_minutes", label: "Durasi maksimum (menit)", min: 30, max: 10080 },
  { name: "cancellation_cutoff_minutes", label: "Batas pembatalan mandiri (menit sebelum mulai)", min: 0, max: 10080 },
  { name: "check_in_before_minutes", label: "Check-in dibuka (menit sebelum mulai)", min: 0, max: 240 },
  { name: "check_in_after_minutes", label: "Check-in ditutup (menit setelah mulai)", min: 0, max: 240 },
] as const;

export function ResourcePolicyForm({ policy, hours, features }: { policy: Policy; hours: Hours[]; features: Feature[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [openDays, setOpenDays] = useState(() => new Set(hours.filter((day) => day.is_active).map((day) => day.day_of_week)));
  const hoursOf = (day: number) => hours.find((item) => item.day_of_week === day);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError(undefined);
    setSuccess(undefined);
    const schedule = weekDays.filter(({ day }) => openDays.has(day)).map(({ day }) => ({
      day_of_week: day,
      opens_at: String(form.get(`opens_${day}`) ?? ""),
      closes_at: String(form.get(`closes_${day}`) ?? ""),
    }));
    if (!schedule.length) {
      setError("Buka ruang minimal satu hari dalam seminggu, atau nonaktifkan ruang dari daftar layanan.");
      return;
    }
    const invalidDay = schedule.find((day) => !day.opens_at || !day.closes_at || day.closes_at <= day.opens_at);
    if (invalidDay) {
      const label = weekDays.find((item) => item.day === invalidDay.day_of_week)?.label;
      setError(`Jam operasional ${label} tidak valid: jam tutup harus setelah jam buka.`);
      return;
    }
    setPending(true);
    try {
      await mutateApi(`/api/v1/admin/bookable-resources/${policy.id}/policy`, {
        expected_revision: policy.revision,
        name: form.get("name"),
        resource_type: form.get("resource_type"),
        description: String(form.get("description") ?? "").trim() || null,
        ...Object.fromEntries(numberFields.map((field) => [field.name, Number(form.get(field.name))])),
        feature_ids: form.getAll("feature_ids"),
        hours: schedule,
        reason: form.get("reason"),
      }, "PUT");
      setSuccess("Aturan ruang disimpan. Permintaan baru dan persetujuan berikutnya memakai aturan ini.");
      // Only the reason is cleared: resetting the whole form would bring back the
      // values from before the save until the refreshed page arrives.
      const reason = formElement.elements.namedItem("reason");
      if (reason instanceof HTMLTextAreaElement) reason.value = "";
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Aturan ruang gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false);
    }
  }

  function toggleDay(day: number, open: boolean) {
    setOpenDays((current) => {
      const next = new Set(current);
      if (open) next.add(day); else next.delete(day);
      return next;
    });
  }

  return <form className="grid gap-5" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {success ? <p className="alert alert-info" role="status">{success}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor="policy-name">Nama ruang</label><input className="form-control" defaultValue={policy.name} id="policy-name" maxLength={160} minLength={2} name="name" required /></div>
      <div><label className="form-label" htmlFor="policy-type">Jenis</label><select className="form-control" defaultValue={policy.resource_type} id="policy-type" name="resource_type"><option value="ROOM">Ruangan</option><option value="LAB">Laboratorium</option></select></div>
      <div className="sm:col-span-2"><label className="form-label" htmlFor="policy-description">Deskripsi (opsional)</label><textarea className="form-control min-h-20" defaultValue={policy.description ?? ""} id="policy-description" maxLength={3000} name="description" /></div>
      {numberFields.map((field) => <div key={field.name}><label className="form-label" htmlFor={`policy-${field.name}`}>{field.label}</label><input className="form-control" defaultValue={policy[field.name]} id={`policy-${field.name}`} max={field.max} min={field.min} name={field.name} required type="number" /></div>)}
    </div>

    <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4">
      <legend className="px-1 font-semibold">Jam operasional (WIB)</legend>
      <p className="text-sm text-[var(--foreground-muted)]">Hari yang tidak dicentang tertutup untuk booking. Booking harus mulai dan selesai pada hari yang sama di dalam jam ini.</p>
      <div className="mt-3 grid gap-2">
        {weekDays.map(({ day, label }) => {
          const current = hoursOf(day);
          const open = openDays.has(day);
          return <div className="grid grid-cols-[7rem_1fr_1fr] items-center gap-3 sm:grid-cols-[8rem_10rem_10rem]" key={day}>
            <label className="flex items-center gap-2 text-sm font-semibold"><input checked={open} name={`open_${day}`} onChange={(event) => toggleDay(day, event.target.checked)} type="checkbox" /> {label}</label>
            <input aria-label={`Jam buka ${label}`} className="form-control" defaultValue={current?.opens_at ?? "07:00"} disabled={!open} name={`opens_${day}`} required={open} step={60} type="time" />
            <input aria-label={`Jam tutup ${label}`} className="form-control" defaultValue={current?.closes_at ?? "21:00"} disabled={!open} name={`closes_${day}`} required={open} step={60} type="time" />
          </div>;
        })}
      </div>
    </fieldset>

    {features.length ? <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4"><legend className="px-1 font-semibold">Fitur</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{features.map((feature) => <label className="flex items-center gap-2 text-sm" key={feature.id}><input defaultChecked={feature.selected} name="feature_ids" type="checkbox" value={feature.id} /> {feature.name}</label>)}</div></fieldset> : null}

    <div><label className="form-label" htmlFor="policy-reason">Alasan perubahan</label><textarea className="form-control min-h-20" id="policy-reason" maxLength={1000} minLength={3} name="reason" required placeholder="Contoh: kapasitas disesuaikan setelah penataan ulang kursi" /></div>
    <p className="text-sm text-[var(--foreground-muted)]">Booking yang sudah disetujui tidak berubah. Permintaan yang masih menunggu diperiksa ulang dengan aturan baru saat Anda menyetujuinya.</p>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Simpan aturan"}</button>
  </form>;
}
