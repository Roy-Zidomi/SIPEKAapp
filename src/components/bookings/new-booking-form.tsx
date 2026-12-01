"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { ResourceWeekCalendar } from "@/components/bookings/resource-week-calendar";
import { campusLocalToIso } from "@/lib/format/datetime";
import { getApi, mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";
import { describeUnavailable, formatDuration, type UnavailableReason } from "@/modules/bookings/availability";

type Resource = {
  id: string;
  code: string;
  name: string;
  resource_type: string;
  capacity: number;
  building_name: string;
  room_name: string;
  min_duration_minutes: number;
  max_duration_minutes: number;
  lead_time_minutes: number;
  available: boolean | null;
  unavailable_reason?: UnavailableReason | null;
  day_opens_at?: string | null;
  day_closes_at?: string | null;
  day_of_week?: number | null;
  features: Array<{ id: string; name: string }>;
};

/** `initialResourceId` selects a given room first, for example from a room page or its QR code. */
export function NewBookingForm({ initialResources, initialResourceId }: { initialResources: Resource[]; initialResourceId?: string }) {
  const router = useRouter();
  const [resources, setResources] = useState(initialResources);
  const [selectedId, setSelectedId] = useState(
    initialResources.some((resource) => resource.id === initialResourceId) ? initialResourceId! : initialResources[0]?.id ?? "",
  );
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  // Length of the last checked request, for the reasons shown on rooms that do not fit it.
  const [checkedMinutes, setCheckedMinutes] = useState(0);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const selected = resources.find((resource) => resource.id === selectedId);

  function pickSlot(startsAt: string, endsAt: string, description: string) {
    if (startRef.current) startRef.current.value = startsAt;
    if (endRef.current) endRef.current.value = endsAt;
    setError(undefined);
    setNotice(`Waktu diisi ${description}. Sesuaikan bila perlu, lalu lengkapi tujuan penggunaan.`);
    startRef.current?.focus();
  }

  async function checkAvailability(form: FormData) {
    const startsAt = campusLocalToIso(form.get("starts_at"));
    const endsAt = campusLocalToIso(form.get("ends_at"));
    const capacity = Number(form.get("participant_count"));
    if (!startsAt || !endsAt || !capacity) {
      setError("Isi waktu dan jumlah peserta sebelum memeriksa ketersediaan.");
      return;
    }
    setChecking(true);
    setError(undefined);
    try {
      const params = new URLSearchParams({ starts_at: startsAt, ends_at: endsAt, capacity: String(capacity) });
      const data = await getApi<{ items: Resource[] }>(`/api/v1/bookable-resources?${params}`);
      setResources(data.items);
      setCheckedMinutes(Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000));
      const firstAvailable = data.items.find((item) => item.available);
      if (firstAvailable) setSelectedId(firstAvailable.id);
      if (!data.items.length) setError(`Tidak ada ruang atau laboratorium dengan kapasitas minimal ${capacity} orang.`);
      else if (!firstAvailable) setError("Tidak ada ruang atau laboratorium yang tersedia pada waktu tersebut. Alasannya tertulis di setiap ruang di bawah.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ketersediaan gagal diperiksa.");
    } finally {
      setChecking(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(undefined);
    try {
      const result = await mutateApi<{ id: string }>("/api/v1/bookings", {
        resource_id: selectedId,
        purpose: form.get("purpose"),
        participant_count: Number(form.get("participant_count")),
        starts_at: campusLocalToIso(form.get("starts_at")),
        ends_at: campusLocalToIso(form.get("ends_at")),
      });
      router.push(`/app/bookings/${result.id}?created=1`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Booking gagal diajukan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false);
    }
  }

  return <form className="panel grid gap-5 p-5 sm:p-6" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor="booking-start">Mulai</label><input className="form-control" id="booking-start" name="starts_at" ref={startRef} required type="datetime-local" onChange={() => setNotice(undefined)} /></div>
      <div><label className="form-label" htmlFor="booking-end">Selesai</label><input className="form-control" id="booking-end" name="ends_at" ref={endRef} required type="datetime-local" onChange={() => setNotice(undefined)} /></div>
      <div><label className="form-label" htmlFor="booking-participants">Jumlah peserta</label><input className="form-control" defaultValue="1" id="booking-participants" min="1" name="participant_count" required type="number" /></div>
      <div className="flex items-end"><button className="button button-secondary w-full" disabled={checking} type="button" onClick={(event) => checkAvailability(new FormData(event.currentTarget.form!))}>{checking ? "Memeriksa..." : "Cek ketersediaan"}</button></div>
    </div>
    <fieldset>
      <legend className="text-lg font-semibold">Pilih ruang atau laboratorium</legend>
      <div className="mt-3 grid gap-3">{resources.map((resource) => <label className={`rounded-[var(--radius-control)] border p-4 ${resource.available === false ? "cursor-not-allowed border-[var(--border)] bg-[var(--surface-muted)]" : selectedId === resource.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)]"}`} key={resource.id}>
        <span className="flex items-start gap-3"><input checked={selectedId === resource.id} disabled={resource.available === false} name="resource_id" type="radio" value={resource.id} onChange={() => setSelectedId(resource.id)} /><span><strong>{resource.name}</strong><span className="mt-1 block text-sm text-[var(--foreground-muted)]">{resource.building_name} · kapasitas {resource.capacity} orang · durasi {formatDuration(resource.min_duration_minutes)}–{formatDuration(resource.max_duration_minutes)}</span>{resource.available === false ? <span className="mt-2 block text-sm font-medium text-[var(--danger-text)]">{describeUnavailable(resource, checkedMinutes) ?? "Tidak tersedia pada waktu tersebut."}</span> : null}{resource.features.length ? <span className="mt-2 block text-xs text-[var(--foreground-muted)]">{resource.features.map((feature) => feature.name).join(", ")}</span> : null}</span></span>
      </label>)}</div>
    </fieldset>
    {selected ? <ResourceWeekCalendar onPick={pickSlot} resourceId={selected.id} /> : null}
    <div><label className="form-label" htmlFor="booking-purpose">Tujuan penggunaan</label><textarea className="form-control min-h-28" id="booking-purpose" maxLength={500} minLength={5} name="purpose" required placeholder="Jelaskan kegiatan dan kebutuhan ruang" /></div>
    <p className="text-sm leading-6 text-[var(--foreground-muted)]">Waktu dalam WIB (Asia/Jakarta), apa pun zona waktu perangkat Anda. Ketersediaan diperiksa kembali saat Admin menyetujui.</p>
    <button className="button button-primary justify-self-start" disabled={pending || !selectedId} type="submit">{pending ? "Mengajukan..." : "Ajukan booking"}</button>
  </form>;
}
