"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { MasterDataManager } from "@/components/admin/master-data-manager";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getApi, mutateApi } from "@/lib/http/client";
import { labelOf, roleLabels } from "@/lib/labels";

type UserRow = { id: string; display_name: string; email: string; role: string; is_active: boolean; must_change_password: boolean };
type ReferenceOption = { id: string; code: string; name: string };

const usersPageSize = 20;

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

export function AdminPanel() {
  const [confirm, confirmDialog] = useConfirm();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [userFilter, setUserFilter] = useState({ q: "", role: "", status: "" });
  const [userPage, setUserPage] = useState({ page: 1, total: 0 });
  const [masterRevision, setMasterRevision] = useState(0);
  const [buildings, setBuildings] = useState<ReferenceOption[]>([]);
  const [categories, setCategories] = useState<ReferenceOption[]>([]);
  const [role, setRole] = useState("REPORTER");
  const [credential, setCredential] = useState<{ email: string; password: string }>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const loadUsers = useCallback((page = 1) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(usersPageSize) });
    for (const [key, value] of Object.entries(userFilter)) if (value) params.set(key, value);
    return getApi<{ items: UserRow[]; page: number; total: number }>(`/api/v1/admin/users?${params}`).then((data) => {
      setUsers(data.items);
      setUserPage({ page: data.page, total: data.total });
    });
  }, [userFilter]);

  useEffect(() => {
    // Debounce typing in the search box; filter changes apply after the same short pause.
    const timer = setTimeout(() => { loadUsers().catch((caught) => setError(caught.message)); }, 250);
    return () => clearTimeout(timer);
  }, [loadUsers]);
  useEffect(() => {
    Promise.all([
      getApi<{ items: ReferenceOption[] }>("/api/v1/reference-data?entity=buildings"),
      getApi<{ items: ReferenceOption[] }>("/api/v1/reference-data?entity=ticket-categories"),
    ]).then(([buildingData, categoryData]) => {
      setBuildings(buildingData.items);
      setCategories(categoryData.items);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Data cakupan gagal dimuat."));
  }, []);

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
      if (role === "TECHNICIAN") setMasterRevision((value) => value + 1);
      setRole("REPORTER");
      await loadUsers(1);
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
      await loadUsers(userPage.page);
      if (user.role === "TECHNICIAN") setMasterRevision((value) => value + 1);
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
          <input aria-label="Nama tampilan" className="form-control" name="display_name" required placeholder="Nama tampilan" />
          <input aria-label="Email" className="form-control" name="email" type="email" required placeholder="Email" />
          <select aria-label="Role" className="form-control" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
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
      <div className="grid gap-3 border-b border-[var(--border)] p-5">
        <h2 className="text-xl font-semibold">Akun aplikasi</h2>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
          <div><label className="sr-only" htmlFor="user-search">Cari akun</label><input className="form-control" id="user-search" onChange={(event) => setUserFilter((current) => ({ ...current, q: event.target.value }))} placeholder="Cari nama atau email" type="search" value={userFilter.q} /></div>
          <div><label className="sr-only" htmlFor="user-role-filter">Filter role</label><select className="form-control" id="user-role-filter" onChange={(event) => setUserFilter((current) => ({ ...current, role: event.target.value }))} value={userFilter.role}><option value="">Semua role</option>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div><label className="sr-only" htmlFor="user-status-filter">Filter status</label><select className="form-control" id="user-status-filter" onChange={(event) => setUserFilter((current) => ({ ...current, status: event.target.value }))} value={userFilter.status}><option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select></div>
        </div>
      </div>
      {users.length ? <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Pengguna</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.display_name}</strong><br /><span>{user.email}</span></td><td>{labelOf(roleLabels, user.role)}</td><td><span className={`badge ${user.is_active ? "badge-success" : "badge-danger"}`}>{user.is_active ? "Aktif" : "Nonaktif"}</span></td><td><button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => toggleUser(user)}>{user.is_active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Tidak ada akun yang cocok.</p>}
      {userPage.total > usersPageSize ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] p-4 text-sm">
        <span className="text-[var(--foreground-muted)]">Menampilkan {(userPage.page - 1) * usersPageSize + 1}–{Math.min(userPage.page * usersPageSize, userPage.total)} dari {userPage.total}</span>
        <div className="flex gap-2">
          <button className="button button-secondary button-compact" disabled={userPage.page <= 1} type="button" onClick={() => void loadUsers(userPage.page - 1)}>Sebelumnya</button>
          <button className="button button-secondary button-compact" disabled={userPage.page * usersPageSize >= userPage.total} type="button" onClick={() => void loadUsers(userPage.page + 1)}>Berikutnya</button>
        </div>
      </div> : null}
    </section>

    <MasterDataManager buildings={buildings} categories={categories} revision={masterRevision} />
    {confirmDialog}
  </div>;
}
