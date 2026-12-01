"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { PhotoPicker, releasePhotos, type PickedPhoto } from "@/components/tickets/photo-picker";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { uploadPhoto } from "@/lib/attachments/upload-photo";
import { mutateApi } from "@/lib/http/client";

/** The requester says they are done with the equipment, with photos of it, before handing it back. */
export function LoanReturnReportForm({ loanId }: { loanId: string }) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string>();
  // A retry after a failed submission reuses photos that already reached storage.
  const uploaded = useRef(new Map<File, string>());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const notes = new FormData(formElement).get("notes");
    if (!photos.length) {
      setError("Lampirkan minimal satu foto alat sebagai bukti.");
      return;
    }
    if (!(await confirm({
      title: "Kirim laporan selesai meminjam?",
      body: `Admin menerima laporan ini beserta ${photos.length} foto. Serahkan alatnya ke petugas; peminjaman selesai setelah Admin mencatat kondisi pengembalian.`,
      confirmLabel: "Kirim laporan",
    }))) return;
    setPending(true);
    setError(undefined);
    try {
      const attachmentIds: string[] = [];
      for (const [index, photo] of photos.entries()) {
        setProgress(`Mengunggah foto ${index + 1} dari ${photos.length}…`);
        let id = uploaded.current.get(photo.file);
        if (!id) {
          id = await uploadPhoto(photo.file, "LOAN_RETURN");
          uploaded.current.set(photo.file, id);
        }
        attachmentIds.push(id);
      }
      setProgress("Mengirim laporan…");
      await mutateApi(`/api/v1/loans/${loanId}/return-report`, { notes, attachment_ids: attachmentIds });
      releasePhotos(photos);
      setPhotos([]);
      uploaded.current.clear();
      formElement.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Laporan selesai gagal dikirim.");
    } finally {
      setPending(false);
      setProgress("");
    }
  }

  return (
    <form aria-label="Selesai meminjam" className="grid gap-3" onSubmit={submit}>
      <div>
        <h3 className="font-semibold">Selesai meminjam</h3>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">Sudah selesai memakai alatnya? Foto alat dan kelengkapannya, tulis kondisinya, lalu serahkan ke petugas.</p>
      </div>
      <PhotoPicker
        disabled={pending}
        hint="Wajib minimal 1 foto, maksimal 3. Foto besar dari kamera diperkecil otomatis."
        id={`loan-return-photos-${loanId}`}
        label="Foto bukti alat"
        onChange={setPhotos}
        photos={photos}
      />
      <div>
        <label className="form-label" htmlFor={`loan-return-notes-${loanId}`}>Kondisi alat dan catatan</label>
        <textarea className="form-control min-h-24" id={`loan-return-notes-${loanId}`} maxLength={2000} minLength={3} name="notes" placeholder="Contoh: proyektor dan kabel HDMI lengkap, berfungsi normal" required />
      </div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {progress ? <p className="text-sm text-[var(--foreground-muted)]" role="status">{progress}</p> : null}
      <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Mengirim…" : "Kirim laporan selesai"}</button>
      {confirmDialog}
    </form>
  );
}
