"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { useConfirm } from "@/components/ui/confirm-dialog";
import { getApi, mutateApi } from "@/lib/http/client";
import { labelOf, roleLabels } from "@/lib/labels";

type UserRow = { id: string; display_name: string; email: string; role: string; is_active: boolean; must_change_password: boolean };
type ReferenceOption = { id: string; code: string; name: string };
type ScopeOption = { id: string; name: string };
type MasterRow = {
  id: string;
  code?: string;
  asset_code?: string;
  name: string;
  type?: string;
  is_active: boolean;
  buildings?: ScopeOption[];
  ticket_categories?: ScopeOption[];
};

const masterEntities = [
  ["buildings", "Gedung"], ["rooms", "Ruangan"], ["facility-categories", "Kategori fasilitas"],
  ["facilities", "Fasilitas"], ["service-domains", "Domain layanan"], ["ticket-categories", "Kategori ticket"], ["vendors", "Vendor"], ["technicians", "Teknisi"],
] as const;

function CheckboxGroup({ legend, name, options, defaults }: {
  legend: string;
  name: string;
  options: ReferenceOption[];
  defaults?: string[];
}) {
  return <fieldset className="rounded-[var(--radius-control)] border border-[var(--border)] p-4">
    <legend className="px-1 text-sm font-semibold">{legend}</legend>
    <div className="mt-1 grid gap-2 sm:grid-cols-2">
      {options.map((option) => <label className="flex items-center gap-2 text-sm" key={option.id}>
        <input defaultChecked={defaults?.includes(option.id)} name={name} type="checkbox" value={option.id} />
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
  onError: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    onError("");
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

export function AdminPanel() {
  const [confirm, confirmDialog] = useConfirm();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [entity, setEntity] = useState("buildings");
  const [master, setMaster] = useState<MasterRow[]>([]);
  const [buildings, setBuildings] = useState<ReferenceOption[]>([]);
  const [categories, setCategories] = useState<ReferenceOption[]>([]);
  const [role, setRole] = useState("REPORTER");
  const [credential, setCredential] = useState<{ email: string; password: string }>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  function loadUsers() {
    return getApi<{ items: UserRow[] }>("/api/v1/admin/users?page_size=50").then((data) => setUsers(data.items));
  }

  const loadMaster = useCallback((selectedEntity: string) => {
    return getApi<{ items: MasterRow[] }>(`/api/v1/admin/master-data/${selectedEntity}`).then((data) => setMaster(data.items));
  }, []);

  useEffect(() => { loadUsers().catch((caught) => setError(caught.message)); }, []);
  useEffect(() => {
    Promise.all([
      getApi<{ items: ReferenceOption[] }>("/api/v1/reference-data?entity=buildings"),
      getApi<{ items: ReferenceOption[] }>("/api/v1/reference-data?entity=ticket-categories"),
    ]).then(([buildingData, categoryData]) => {
      setBuildings(buildingData.items);
      setCategories(categoryData.items);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Data cakupan gagal dimuat."));
  }, []);
  useEffect(() => {
    loadMaster(entity).catch((caught) => setError(caught.message));
  }, [entity, loadMaster]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError(undefined); setCredential(undefined);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await mutateApi<{ user: UserRow; temporary_password: string }>("/api/v1/admin/users", {
        display_name: form.get("display_name"),
        email: form.get("email"),
        role: form.get("role"),
        building_ids: form.getAll("building_ids"),
        ticket_category_ids: form.getAll("ticket_category_ids"),
      });
      setCredential({ email: result.user.email, password: result.temporary_password });
      formElement.reset();
      setRole("REPORTER");
      await loadUsers();
      if (entity === "technicians") await loadMaster("technicians");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Akun gagal dibuat."); }
    finally { setPending(false); }
  }

  async function toggleUser(user: UserRow) {
    if (user.is_active && !(await confirm({
      title: `Nonaktifkan ${user.display_name}?`,
      body: "Akun tidak dapat masuk sampai diaktifkan kembali. Riwayat pekerjaannya tetap tersimpan.",
      confirmLabel: "Nonaktifkan",
      tone: "danger",
    }))) return;
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/admin/users/${user.id}`, { is_active: !user.is_active, reason: user.is_active ? "Dinonaktifkan melalui panel admin" : "Diaktifkan melalui panel admin" }, "PATCH");
      await loadUsers();
      if (user.role === "TECHNICIAN" && entity === "technicians") await loadMaster("technicians");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Status akun gagal diubah."); }
    finally { setPending(false); }
  }

  return <div className="grid gap-6">
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {credential ? <div className="alert alert-warning" role="status"><strong>Simpan sekarang—hanya ditampilkan sekali.</strong><p className="mt-2 font-mono text-xs">{credential.email}<br />{credential.password}</p><button className="button button-secondary mt-3" type="button" onClick={() => navigator.clipboard.writeText(credential.password)}>Salin password</button></div> : null}

    <section className="panel p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Buat akun</h2>
      <form className="mt-5 grid gap-4" onSubmit={createUser}>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="form-control" name="display_name" required placeholder="Nama tampilan" />
          <input className="form-control" name="email" type="email" required placeholder="Email" />
          <select className="form-control" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="REPORTER">Pelapor</option><option value="COORDINATOR">Koordinator</option><option value="TECHNICIAN">Teknisi</option><option value="ADMIN">Administrator</option>
          </select>
        </div>
        {role === "TECHNICIAN" ? <div className="grid gap-3 lg:grid-cols-2">
          <CheckboxGroup legend="Gedung kerja teknisi *" name="building_ids" options={buildings} />
          <CheckboxGroup legend="Bidang penanganan *" name="ticket_category_ids" options={categories} />
        </div> : null}
        <div><button className="button button-primary" disabled={pending} type="submit">Buat akun</button></div>
      </form>
    </section>

    <section className="panel overflow-hidden">
      <div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Akun aplikasi</h2></div>
      <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Pengguna</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.display_name}</strong><br /><span>{user.email}</span></td><td>{labelOf(roleLabels, user.role)}</td><td>{user.is_active ? "Aktif" : "Nonaktif"}</td><td><button className="button button-secondary" disabled={pending} type="button" onClick={() => toggleUser(user)}>{user.is_active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div>
    </section>

    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-5"><div><h2 className="text-xl font-semibold">Data induk</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Setiap perubahan dicatat dalam audit sistem.</p></div><select className="form-control max-w-56" value={entity} onChange={(event) => setEntity(event.target.value)}>{masterEntities.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
      <ul className="divide-y divide-[var(--border)]">{master.map((item) => <li className="p-4" key={item.id}>
        <div className="flex items-start justify-between gap-4"><div><strong>{item.name}</strong><p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{item.code ?? item.asset_code ?? item.id}</p>{item.type === "INTERNAL" ? <p className="mt-2 text-sm text-[var(--foreground-muted)]">Gedung: {item.buildings?.map((entry) => entry.name).join(", ") || "Belum diatur"}<br />Bidang: {item.ticket_categories?.map((entry) => entry.name).join(", ") || "Belum diatur"}</p> : null}</div><span className={`badge ${item.is_active ? "badge-success" : "badge-danger"}`}>{item.is_active ? "Aktif" : "Nonaktif"}</span></div>
        {entity === "technicians" && item.type === "INTERNAL" ? <TechnicianScopeEditor item={item} buildings={buildings} categories={categories} onSaved={() => loadMaster("technicians")} onError={(message) => setError(message || undefined)} /> : null}
      </li>)}</ul>
    </section>
    {confirmDialog}
  </div>;
}
