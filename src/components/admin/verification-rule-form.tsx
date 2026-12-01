"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

/** The Admin's switch for "another coordinator verifies results a coordinator recorded". */
export function VerificationRuleForm({ enabled, activeCoordinators }: { enabled: boolean; activeCoordinators: number }) {
  const router = useRouter();
  const [checked, setChecked] = useState(enabled);
  // The saved value, known before the page refresh brings the new prop.
  const [saved, setSaved] = useState(enabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const changed = checked !== saved;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true); setError(undefined); setNotice(undefined);
    try {
      await mutateApi("/api/v1/admin/verification-rule", { separate_result_verifier: checked, reason: form.get("reason") }, "PUT");
      formElement.reset();
      setSaved(checked);
      setNotice(checked
        ? "Aturan aktif. Hasil yang dicatat Koordinator kini diverifikasi Koordinator lain."
        : "Aturan nonaktif. Koordinator dapat memverifikasi hasil yang ia catat sendiri.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Aturan gagal disimpan.");
    } finally {
      setPending(false);
    }
  }

  return <form className="grid gap-4" onSubmit={submit}>
    <label className="flex items-start gap-3">
      <input checked={checked} className="mt-1 size-4" onChange={(event) => { setChecked(event.target.checked); setNotice(undefined); }} type="checkbox" />
      <span>
        <strong>Hasil pekerjaan vendor diverifikasi Koordinator lain</strong>
        <span className="mt-1 block text-sm text-[var(--foreground-muted)]">Koordinator yang mencatat hasil pekerjaan vendor tidak dapat memverifikasinya sendiri. Koordinator lain menerima notifikasi untuk memeriksanya. Hasil dari teknisi internal tidak terpengaruh, karena teknisi tidak pernah memverifikasi hasilnya sendiri.</span>
      </span>
    </label>
    {checked && activeCoordinators < 2 ? (
      <p className="alert alert-warning" role="status">
        Saat ini hanya ada {activeCoordinators} Koordinator aktif. Selama tidak ada Koordinator kedua, hasil vendor yang ia catat tidak dapat diverifikasi dan laporannya tidak dapat ditutup.
      </p>
    ) : null}
    {changed ? (
      <div>
        <label className="form-label" htmlFor="verification-rule-reason">Alasan perubahan</label>
        <input className="form-control" id="verification-rule-reason" maxLength={1000} minLength={3} name="reason" placeholder="Contoh: kebijakan pemeriksaan pekerjaan pihak ketiga" required />
      </div>
    ) : null}
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    <button className="button button-primary justify-self-start" disabled={pending || !changed} type="submit">{pending ? "Menyimpan…" : "Simpan aturan"}</button>
  </form>;
}
