"use client";

import { UserPlus, UsersThree } from "@phosphor-icons/react";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";

import { MasterDataManager } from "@/components/admin/master-data-manager";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { getApi, mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";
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

/**
 * Replaces a forgotten password with a temporary one that the Admin hands to the
 * owner in person. The owner must set their own password at the next sign-in.
 * A modal dialog keeps the form on screen on a phone, where the account table
 * scrolls sideways.
 */
function ResetPasswordDialog({ user, onReset, onClose }: { user: UserRow; onReset: () => void; onClose: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [password, setPassword] = useState<string>();

  // The form and its focused button go away on success; keep keyboard focus inside the dialog.
  useEffect(() => {
    if (password) copyRef.current?.focus();
  }, [password]);

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  const close = () => dialogRef.current?.close();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPending(true); setError(undefined);
    try {
      const result = await mutateApi<{ temporary_password: string }>(`/api/v1/admin/users/${user.id}/reset-credentials`, {
        reason: new FormData(formElement).get("reason"),
      });
      setPassword(result.temporary_password);
      onReset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kata sandi gagal direset.");
      showFieldErrors(formElement, caught);
    } finally { setPending(false); }
  }

  return <dialog
    aria-labelledby={titleId}
    className="confirm-dialog"
    onClose={onClose}
    // Escape during the request would hide a temporary password that is already in force.
    onCancel={(event) => { if (pending) event.preventDefault(); }}
    ref={dialogRef}
  >
    <h2 className="text-lg font-semibold [overflow-wrap:anywhere]" id={titleId}>Reset kata sandi {user.display_name}</h2>
    {password ? <div className="mt-4 grid gap-3" role="status">
      <p className="alert alert-warning font-semibold">Kata sandi sementara dibuat. Simpan sekarang—hanya ditampilkan sekali.</p>
      <p className="text-sm leading-6">Berikan langsung kepada {user.display_name}, bukan lewat grup atau kanal umum. Kata sandi lamanya sudah tidak berlaku, dan saat masuk ia langsung diminta membuat kata sandi baru.</p>
      <p className="break-all rounded-[var(--radius-control)] bg-[var(--surface-muted)] px-3 py-2.5 font-mono text-sm">{user.email}<br />{password}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="button button-secondary" ref={copyRef} type="button" onClick={() => navigator.clipboard.writeText(password)}>Salin kata sandi</button>
        <button className="button button-primary" type="button" onClick={close}>Selesai</button>
      </div>
    </div> : <form aria-label={`Reset kata sandi ${user.display_name}`} className="mt-3 grid gap-4" onSubmit={submit}>
      <p className="text-sm leading-6 text-[var(--foreground-muted)]"><span className="break-all">{user.email}</span>. Kata sandinya yang sekarang langsung tidak berlaku. Anda mendapat kata sandi sementara untuk diberikan langsung kepadanya, dan ia wajib menggantinya saat masuk.</p>
      <div><label className="form-label" htmlFor={`reset-reason-${user.id}`}>Alasan dan cara memastikan identitas</label><input className="form-control" id={`reset-reason-${user.id}`} maxLength={1000} minLength={3} name="reason" placeholder="Contoh: Lupa kata sandi, dicek dengan kartu mahasiswa" required /></div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="button button-secondary" disabled={pending} type="button" onClick={close}>Batal</button>
        <button className="button button-danger" disabled={pending} type="submit">{pending ? "Memproses…" : "Reset sekarang"}</button>
      </div>
    </form>}
  </dialog>;
}

export function AdminPanel({ currentUserId }: { currentUserId: string }) {
  const [confirm, confirmDialog] = useConfirm();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [userFilter, setUserFilter] = useState({ q: "", role: "", status: "" });
  const [userPage, setUserPage] = useState({ page: 1, total: 0 });
  const [masterRevision, setMasterRevision] = useState(0);
  const [buildings, setBuildings] = useState<ReferenceOption[]>([]);
  const [categories, setCategories] = useState<ReferenceOption[]>([]);
  const [role, setRole] = useState("REPORTER");
  const [credential, setCredential] = useState<{ email: string; password: string }>();
  const [resetting, setResetting] = useState<UserRow>();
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
    {credential ? <div className="alert alert-warning" role="status"><strong>Simpan sekarang—hanya ditampilkan sekali.</strong><p className="mt-2 font-mono text-xs">{credential.email}<br />{credential.password}</p><button className="button button-secondary mt-3" type="button" onClick={() => navigator.clipboard.writeText(credential.password)}>Salin kata sandi</button></div> : null}

    <section className="panel p-5 sm:p-6">
      <h2 className="card-title text-xl"><UserPlus aria-hidden="true" className="card-title-icon" size={20} />Buat akun</h2>
      <form className="mt-5 grid gap-4" onSubmit={createUser}>
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Nama tampilan" className="form-control" name="display_name" required placeholder="Nama tampilan" />
          <input aria-label="Email" className="form-control" name="email" type="email" required placeholder="Email" />
          <select aria-label="Peran" className="form-control" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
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
        <h2 className="card-title text-xl"><UsersThree aria-hidden="true" className="card-title-icon" size={20} />Akun aplikasi</h2>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
          <div><label className="sr-only" htmlFor="user-search">Cari akun</label><input className="form-control" id="user-search" onChange={(event) => setUserFilter((current) => ({ ...current, q: event.target.value }))} placeholder="Cari nama atau email" type="search" value={userFilter.q} /></div>
          <div><label className="sr-only" htmlFor="user-role-filter">Filter peran</label><select className="form-control" id="user-role-filter" onChange={(event) => setUserFilter((current) => ({ ...current, role: event.target.value }))} value={userFilter.role}><option value="">Semua peran</option>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div><label className="sr-only" htmlFor="user-status-filter">Filter status</label><select className="form-control" id="user-status-filter" onChange={(event) => setUserFilter((current) => ({ ...current, status: event.target.value }))} value={userFilter.status}><option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select></div>
        </div>
      </div>
      {users.length ? <div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Pengguna</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}>
        <td><strong>{user.display_name}</strong><br /><span>{user.email}</span></td>
        <td>{labelOf(roleLabels, user.role)}</td>
        <td><span className={`badge ${user.is_active ? "badge-success" : "badge-danger"}`}>{user.is_active ? "Aktif" : "Nonaktif"}</span>{user.must_change_password ? <span className="mt-1 block">Wajib ganti kata sandi</span> : null}</td>
        <td><div className="flex flex-wrap gap-2">
          <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => toggleUser(user)}>{user.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
          {user.is_active && user.id !== currentUserId ? <button aria-haspopup="dialog" className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => setResetting(user)}>Reset kata sandi</button> : null}
        </div></td>
      </tr>)}</tbody></table></div> : <p className="p-6 text-sm text-[var(--foreground-muted)]">Tidak ada akun yang cocok.</p>}
      {userPage.total > usersPageSize ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] p-4 text-sm">
        <span className="text-[var(--foreground-muted)]">Menampilkan {(userPage.page - 1) * usersPageSize + 1}–{Math.min(userPage.page * usersPageSize, userPage.total)} dari {userPage.total}</span>
        <div className="flex gap-2">
          <button className="button button-secondary button-compact" disabled={userPage.page <= 1} type="button" onClick={() => void loadUsers(userPage.page - 1)}>Sebelumnya</button>
          <button className="button button-secondary button-compact" disabled={userPage.page * usersPageSize >= userPage.total} type="button" onClick={() => void loadUsers(userPage.page + 1)}>Berikutnya</button>
        </div>
      </div> : null}
    </section>

    <MasterDataManager buildings={buildings} categories={categories} revision={masterRevision} />
    {resetting ? <ResetPasswordDialog key={resetting.id} user={resetting} onClose={() => setResetting(undefined)} onReset={() => { loadUsers(userPage.page).catch((caught) => setError(caught.message)); }} /> : null}
    {confirmDialog}
  </div>;
}
