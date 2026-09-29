"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

type Option = { id: string; code: string; name: string };

export function EquipmentCatalogForms({ equipmentTypes, rooms, categories }: { equipmentTypes: Option[]; rooms: Option[]; categories: Option[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>, kind: "type" | "asset") {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true); setError(undefined); setMessage(undefined);
    try {
      if (kind === "type") {
        await mutateApi("/api/v1/admin/equipment-types", {
          ticket_category_id: form.get("ticket_category_id"), code: form.get("code"), name: form.get("name"),
          description: form.get("description") || null, max_loan_days: Number(form.get("max_loan_days")),
        });
      } else {
        await mutateApi("/api/v1/admin/equipment-assets", {
          equipment_type_id: form.get("equipment_type_id"), home_room_id: form.get("home_room_id"),
          asset_code: form.get("asset_code"), name: form.get("name"), condition: form.get("condition"),
        });
      }
      setMessage(kind === "type" ? "Jenis alat berhasil dibuat." : "Aset berhasil didaftarkan.");
      formElement.reset(); router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Katalog alat gagal diperbarui.");
    } finally { setPending(false); }
  }

  return <div className="grid gap-5 lg:grid-cols-2">
    <form className="grid content-start gap-4" onSubmit={(event) => submit(event, "type")}><h3 className="font-semibold">Jenis alat</h3><div><label className="form-label" htmlFor="equipment-category">Kategori kerusakan</label><select className="form-control" id="equipment-category" name="ticket_category_id" required><option value="">Pilih kategori</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="form-label" htmlFor="equipment-type-code">Kode</label><input className="form-control" id="equipment-type-code" name="code" required /></div><div><label className="form-label" htmlFor="equipment-type-name">Nama</label><input className="form-control" id="equipment-type-name" name="name" required /></div></div><div><label className="form-label" htmlFor="equipment-max-days">Maksimal hari</label><input className="form-control" defaultValue="7" id="equipment-max-days" max="90" min="1" name="max_loan_days" required type="number" /></div><div><label className="form-label" htmlFor="equipment-description">Deskripsi</label><textarea className="form-control min-h-20" id="equipment-description" name="description" /></div><button className="button button-primary justify-self-start" disabled={pending} type="submit">Tambah jenis alat</button></form>
    <form className="grid content-start gap-4" onSubmit={(event) => submit(event, "asset")}><h3 className="font-semibold">Aset serial</h3><div><label className="form-label" htmlFor="asset-type">Jenis alat</label><select className="form-control" id="asset-type" name="equipment_type_id" required><option value="">Pilih jenis</option>{equipmentTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div><label className="form-label" htmlFor="asset-room">Lokasi asal</label><select className="form-control" id="asset-room" name="home_room_id" required><option value="">Pilih ruangan</option>{rooms.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="form-label" htmlFor="asset-code">Kode aset</label><input className="form-control" id="asset-code" name="asset_code" required /></div><div><label className="form-label" htmlFor="asset-name">Nama aset</label><input className="form-control" id="asset-name" name="name" required /></div></div><div><label className="form-label" htmlFor="asset-condition">Kondisi</label><select className="form-control" id="asset-condition" name="condition"><option value="EXCELLENT">Sangat baik</option><option value="GOOD">Baik</option><option value="FAIR">Cukup</option><option value="DAMAGED">Rusak</option></select></div><button className="button button-primary justify-self-start" disabled={pending} type="submit">Daftarkan aset</button></form>
    {error ? <p className="alert alert-error lg:col-span-2" role="alert">{error}</p> : null}{message ? <p className="alert alert-info lg:col-span-2" role="status">{message}</p> : null}
  </div>;
}
