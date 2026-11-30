"use client";

import { IdentificationCard, Image as ImageIcon, Key, UserCircle } from "@phosphor-icons/react";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { PasswordInput } from "@/components/auth/password-input";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ClientApiError, mutateApi } from "@/lib/http/client";
import { roleLabels } from "@/lib/labels";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { formatLongDate } from "@/lib/format/datetime";

export type ProfileView = {
  id: string;
  display_name: string;
  email: string;
  role: "REPORTER" | "COORDINATOR" | "TECHNICIAN" | "ADMIN";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  has_avatar: boolean;
  avatar_url: string | null;
  avatar_expires_in: number | null;
};

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "U";
}

function errorText(caught: unknown, fallback: string) {
  if (caught instanceof ClientApiError || caught instanceof Error) return caught.message;
  return fallback;
}

export function ProfileClient({ initialProfile }: Readonly<{ initialProfile: ProfileView }>) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [avatarFile, setAvatarFile] = useState<File>();
  const [avatarPreview, setAvatarPreview] = useState<string>();
  const [avatarPending, setAvatarPending] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<string>();
  const [avatarError, setAvatarError] = useState<string>();
  const [namePending, setNamePending] = useState(false);
  const [nameMessage, setNameMessage] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const [confirm, confirmDialog] = useConfirm();
  const [passwordPending, setPasswordPending] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  function chooseAvatar(file: File | undefined) {
    setAvatarError(undefined);
    setAvatarMessage(undefined);
    if (!file) {
      setAvatarFile(undefined);
      setAvatarPreview(undefined);
      return;
    }
    if (!(["image/jpeg", "image/png", "image/webp"].includes(file.type)) || file.size > 1_000_000) {
      setAvatarFile(undefined);
      setAvatarPreview(undefined);
      setAvatarError("Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 1 MB.");
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function uploadAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!avatarFile) {
      setAvatarError("Pilih foto terlebih dahulu.");
      return;
    }
    setAvatarPending(true);
    setAvatarError(undefined);
    setAvatarMessage(undefined);
    try {
      const intent = await mutateApi<{
        path: string;
        token: string;
        mime_type: "image/jpeg" | "image/png" | "image/webp";
      }>("/api/v1/profile/avatar/upload-intent", {
        mime_type: avatarFile.type,
        size_bytes: avatarFile.size,
      });
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.storage
        .from("profile-avatars")
        .uploadToSignedUrl(intent.path, intent.token, avatarFile, { contentType: avatarFile.type });
      if (error) throw new Error("Foto profil gagal diunggah. Coba kembali.");

      const updated = await mutateApi<ProfileView>("/api/v1/profile/avatar/complete", {
        path: intent.path,
        mime_type: avatarFile.type,
      });
      setProfile(updated);
      setAvatarFile(undefined);
      setAvatarPreview(undefined);
      formElement.reset();
      setAvatarMessage("Foto profil berhasil diperbarui.");
      router.refresh();
    } catch (caught) {
      setAvatarError(errorText(caught, "Foto profil belum dapat diperbarui."));
    } finally {
      setAvatarPending(false);
    }
  }

  async function removeAvatar() {
    if (!(await confirm({ title: "Hapus foto profil?", body: "Foto akan dihapus permanen dan diganti inisial nama Anda.", confirmLabel: "Hapus foto", tone: "danger" }))) return;
    setAvatarPending(true);
    setAvatarError(undefined);
    setAvatarMessage(undefined);
    try {
      const updated = await mutateApi<ProfileView>("/api/v1/profile/avatar", undefined, "DELETE");
      setProfile(updated);
      setAvatarFile(undefined);
      setAvatarPreview(undefined);
      setAvatarMessage("Foto profil berhasil dihapus.");
      router.refresh();
    } catch (caught) {
      setAvatarError(errorText(caught, "Foto profil belum dapat dihapus."));
    } finally {
      setAvatarPending(false);
    }
  }

  async function updateName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNamePending(true);
    setNameError(undefined);
    setNameMessage(undefined);
    const form = new FormData(event.currentTarget);
    try {
      const updated = await mutateApi<ProfileView>("/api/v1/profile", {
        display_name: form.get("display_name"),
      }, "PATCH");
      setProfile(updated);
      setNameMessage("Nama berhasil diperbarui.");
      router.refresh();
    } catch (caught) {
      setNameError(errorText(caught, "Nama belum dapat diperbarui."));
    } finally {
      setNamePending(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordPending(true);
    setPasswordError(undefined);
    setPasswordMessage(undefined);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await mutateApi("/api/v1/auth/password", {
        password: form.get("password"),
        confirmation: form.get("confirmation"),
      });
      formElement.reset();
      setPasswordMessage("Kata sandi berhasil diperbarui.");
    } catch (caught) {
      setPasswordError(errorText(caught, "Kata sandi belum dapat diperbarui."));
    } finally {
      setPasswordPending(false);
    }
  }

  const displayedAvatar = avatarPreview ?? profile.avatar_url;

  return (
    <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
      <div className="grid gap-6">
        <section className="panel p-5 sm:p-7" aria-labelledby="avatar-title">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex size-32 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--accent-soft)] text-3xl font-bold text-[var(--accent-strong)]">
              {displayedAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="size-full object-cover" src={displayedAvatar} alt={`Foto profil ${profile.display_name}`} />
              ) : initials(profile.display_name)}
            </div>
            <div>
              <p className="eyebrow">Identitas visual</p>
              <h2 id="avatar-title" className="card-title mt-2 text-xl"><ImageIcon aria-hidden="true" className="card-title-icon" size={20} />Foto profil</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--foreground-muted)]">JPG, PNG, atau WebP. Maksimal 1 MB dan disimpan di penyimpanan privat.</p>
            </div>
          </div>
          <form className="mt-6 grid gap-4" onSubmit={uploadAvatar}>
            <input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseAvatar(event.target.files?.[0])} />
            {avatarMessage ? <p className="alert alert-info" role="status">{avatarMessage}</p> : null}
            {avatarError ? <p className="alert alert-error" role="alert">{avatarError}</p> : null}
            <div className="flex flex-wrap gap-3">
              <button className="button button-primary" type="submit" disabled={avatarPending || !avatarFile}>{avatarPending ? "Memproses..." : "Simpan foto"}</button>
              {profile.has_avatar ? <button className="button button-secondary" type="button" disabled={avatarPending} onClick={removeAvatar}>Hapus foto</button> : null}
            </div>
          </form>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="identity-title">
          <p className="eyebrow">Data profil</p>
          <h2 id="identity-title" className="card-title mt-2 text-xl"><IdentificationCard aria-hidden="true" className="card-title-icon" size={20} />Nama pengguna</h2>
          <form className="mt-5 grid gap-4" onSubmit={updateName}>
            <div>
              <label className="form-label" htmlFor="profile_display_name">Nama lengkap</label>
              <input className="form-control" id="profile_display_name" name="display_name" type="text" autoComplete="name" defaultValue={profile.display_name} minLength={2} maxLength={120} required />
            </div>
            {nameMessage ? <p className="alert alert-info" role="status">{nameMessage}</p> : null}
            {nameError ? <p className="alert alert-error" role="alert">{nameError}</p> : null}
            <div><button className="button button-primary" type="submit" disabled={namePending}>{namePending ? "Menyimpan..." : "Simpan nama"}</button></div>
          </form>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="password-title">
          <p className="eyebrow">Keamanan</p>
          <h2 id="password-title" className="card-title mt-2 text-xl"><Key aria-hidden="true" className="card-title-icon" size={20} />Ganti kata sandi</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--foreground-muted)]">Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.</p>
          <form className="mt-5 grid gap-4" onSubmit={updatePassword}>
            <div>
              <label className="form-label" htmlFor="profile_password">Kata sandi baru</label>
              <PasswordInput id="profile_password" name="password" autoComplete="new-password" minLength={12} maxLength={200} required />
            </div>
            <div>
              <label className="form-label" htmlFor="profile_confirmation">Konfirmasi kata sandi baru</label>
              <PasswordInput id="profile_confirmation" name="confirmation" autoComplete="new-password" minLength={12} maxLength={200} required />
            </div>
            {passwordMessage ? <p className="alert alert-info" role="status">{passwordMessage}</p> : null}
            {passwordError ? <p className="alert alert-error" role="alert">{passwordError}</p> : null}
            <div><button className="button button-primary" type="submit" disabled={passwordPending}>{passwordPending ? "Menyimpan..." : "Perbarui kata sandi"}</button></div>
          </form>
        </section>
      </div>

      <aside className="panel overflow-hidden lg:sticky lg:top-6" aria-labelledby="account-title">
        <div className="border-b border-[var(--border)] p-5 sm:p-6">
          <p className="eyebrow">Informasi akun</p>
          <h2 id="account-title" className="card-title mt-2 text-xl"><UserCircle aria-hidden="true" className="card-title-icon" size={20} />{profile.display_name}</h2>
          <p className="mt-1 break-all text-sm text-[var(--foreground-muted)]">{profile.email}</p>
        </div>
        <dl className="detail-grid p-5 sm:p-6">
          <div><dt>Peran</dt><dd>{roleLabels[profile.role]}</dd></div>
          <div><dt>Status akun</dt><dd><span className={`badge ${profile.is_active ? "badge-success" : "badge-danger"}`}>{profile.is_active ? "Aktif" : "Nonaktif"}</span></dd></div>
          <div><dt>Terdaftar sejak</dt><dd>{formatLongDate(profile.created_at)}</dd></div>
          <div><dt>Terakhir diperbarui</dt><dd>{formatLongDate(profile.updated_at)}</dd></div>
          <div><dt>ID pengguna</dt><dd className="break-all font-mono text-xs">{profile.id}</dd></div>
        </dl>
        <p className="border-t border-[var(--border)] p-5 text-xs leading-5 text-[var(--foreground-muted)] sm:p-6">Email, peran, dan status akun hanya dapat diubah melalui Administrator.</p>
      </aside>
      {confirmDialog}
    </div>
  );
}
