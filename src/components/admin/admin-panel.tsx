"use client";

import { useEffect, useState, type FormEvent } from "react";

import { getApi, mutateApi } from "@/lib/http/client";

type UserRow = { id: string; display_name: string; email: string; role: string; is_active: boolean; must_change_password: boolean };
type MasterRow = { id: string; code?: string; asset_code?: string; name: string; is_active: boolean };
const masterEntities = [
  ["buildings", "Gedung"], ["rooms", "Ruangan"], ["facility-categories", "Kategori fasilitas"],
  ["facilities", "Fasilitas"], ["ticket-categories", "Kategori ticket"], ["vendors", "Vendor"], ["technicians", "Teknisi"],
] as const;

export function AdminPanel() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [entity, setEntity] = useState("buildings");
  const [master, setMaster] = useState<MasterRow[]>([]);
  const [credential, setCredential] = useState<{ email: string; password: string }>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  function loadUsers() {
    return getApi<{ items: UserRow[] }>("/api/v1/admin/users?page_size=50").then((data) => setUsers(data.items));
  }
  useEffect(() => { loadUsers().catch((caught) => setError(caught.message)); }, []);
  useEffect(() => {
    getApi<{ items: MasterRow[] }>(`/api/v1/admin/master-data/${entity}`)
      .then((data) => setMaster(data.items))
      .catch((caught) => setError(caught.message));
  }, [entity]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError(undefined); setCredential(undefined);
    const form = new FormData(event.currentTarget);
    try {
      const result = await mutateApi<{ user: UserRow; temporary_password: string }>("/api/v1/admin/users", {
        display_name: form.get("display_name"), email: form.get("email"), role: form.get("role"),
      });
      setCredential({ email: result.user.email, password: result.temporary_password });
      event.currentTarget.reset(); await loadUsers();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Akun gagal dibuat."); }
    finally { setPending(false); }
  }

  async function toggleUser(user: UserRow) {
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/admin/users/${user.id}`, { is_active: !user.is_active, reason: user.is_active ? "Dinonaktifkan melalui panel admin" : "Diaktifkan melalui panel admin" }, "PATCH");
      await loadUsers();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Status akun gagal diubah."); }
    finally { setPending(false); }
  }

  return <div className="grid gap-6">
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {credential ? <div className="alert alert-warning" role="status"><strong>Simpan sekarang—hanya ditampilkan sekali.</strong><p className="mt-2 font-mono text-xs">{credential.email}<br />{credential.password}</p><button className="button button-secondary mt-3" type="button" onClick={() => navigator.clipboard.writeText(credential.password)}>Salin password</button></div> : null}
    <section className="panel p-5 sm:p-6"><h2 className="text-xl font-semibold">Buat akun</h2><form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={createUser}><input className="form-control" name="display_name" required placeholder="Nama tampilan" /><input className="form-control" name="email" type="email" required placeholder="Email" /><select className="form-control" name="role"><option value="REPORTER">Pelapor</option><option value="COORDINATOR">Koordinator</option><option value="TECHNICIAN">Teknisi</option><option value="ADMIN">Administrator</option></select><button className="button button-primary" disabled={pending} type="submit">Buat akun</button></form></section>
    <section className="panel overflow-hidden"><div className="border-b border-[var(--border)] p-5"><h2 className="text-xl font-semibold">Akun aplikasi</h2></div><div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Pengguna</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.display_name}</strong><br /><span>{user.email}</span></td><td>{user.role}</td><td>{user.is_active ? "Aktif" : "Nonaktif"}</td><td><button className="button button-secondary" disabled={pending} type="button" onClick={() => toggleUser(user)}>{user.is_active ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div></section>
    <section className="panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-5"><div><h2 className="text-xl font-semibold">Data induk</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">Koreksi dilakukan melalui API admin dan seluruh perubahan diaudit.</p></div><select className="form-control max-w-56" value={entity} onChange={(event) => setEntity(event.target.value)}>{masterEntities.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div><ul className="divide-y divide-[var(--border)]">{master.map((item) => <li className="flex items-center justify-between gap-4 p-4" key={item.id}><div><strong>{item.name}</strong><p className="mt-1 font-mono text-xs text-[var(--foreground-muted)]">{item.code ?? item.asset_code ?? item.id}</p></div><span className={`badge ${item.is_active ? "badge-success" : "badge-danger"}`}>{item.is_active ? "Aktif" : "Nonaktif"}</span></li>)}</ul></section>
  </div>;
}
