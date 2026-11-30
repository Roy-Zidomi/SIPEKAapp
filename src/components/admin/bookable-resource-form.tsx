"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

type Option = { id: string; code: string; name: string };

export function BookableResourceForm({ rooms, features }: { rooms: Option[]; features: Option[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(undefined);
    setSuccess(undefined);
    try {
      await mutateApi("/api/v1/admin/bookable-resources", {
        room_id: form.get("room_id"),
        code: form.get("code"),
        name: form.get("name"),
        resource_type: form.get("resource_type"),
        capacity: Number(form.get("capacity")),
        min_duration_minutes: Number(form.get("min_duration_minutes")),
        max_duration_minutes: Number(form.get("max_duration_minutes")),
        lead_time_minutes: Number(form.get("lead_time_minutes")),
        feature_ids: form.getAll("feature_ids"),
      });
      setSuccess("Ruang booking berhasil dibuat.");
      formElement.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ruang booking gagal dibuat.");
    } finally {
      setPending(false);
    }
  }

  return <form className="grid gap-4" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {success ? <p className="alert alert-info" role="status">{success}</p> : null}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor="resource-room">Ruangan</label><select className="form-control" id="resource-room" name="room_id" required><option value="">Pilih ruangan</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name} ({room.code})</option>)}</select></div>
      <div><label className="form-label" htmlFor="resource-type">Jenis</label><select className="form-control" id="resource-type" name="resource_type"><option value="ROOM">Ruangan</option><option value="LAB">Laboratorium</option></select></div>
      <div><label className="form-label" htmlFor="resource-code">Kode ruang booking</label><input className="form-control" id="resource-code" name="code" required placeholder="BOOK-TULT-101" /></div>
      <div><label className="form-label" htmlFor="resource-name">Nama ruang booking</label><input className="form-control" id="resource-name" name="name" required placeholder="Ruang Kolaborasi TULT 101" /></div>
      <div><label className="form-label" htmlFor="resource-capacity">Kapasitas</label><input className="form-control" defaultValue="20" id="resource-capacity" min="1" name="capacity" required type="number" /></div>
      <div><label className="form-label" htmlFor="resource-lead">Diajukan paling lambat (menit sebelum mulai)</label><input className="form-control" defaultValue="60" id="resource-lead" min="0" name="lead_time_minutes" required type="number" /></div>
      <div><label className="form-label" htmlFor="resource-min-duration">Durasi minimum</label><input className="form-control" defaultValue="30" id="resource-min-duration" min="15" name="min_duration_minutes" required type="number" /></div>
      <div><label className="form-label" htmlFor="resource-max-duration">Durasi maksimum</label><input className="form-control" defaultValue="240" id="resource-max-duration" min="30" name="max_duration_minutes" required type="number" /></div>
    </div>
    <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4"><legend className="px-1 font-semibold">Fitur</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{features.map((feature) => <label className="flex items-center gap-2 text-sm" key={feature.id}><input name="feature_ids" type="checkbox" value={feature.id} /> {feature.name}</label>)}</div></fieldset>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Tambah ruang booking"}</button>
  </form>;
}
