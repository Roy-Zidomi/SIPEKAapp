"use client";

import { Lightning } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { PhotoPicker, releasePhotos, type PickedPhoto } from "@/components/tickets/photo-picker";
import { useConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";
import { uploadPhoto } from "@/lib/attachments/upload-photo";
import { campusLocalToIso, campusLocalValue } from "@/lib/format/datetime";
import { getApi, mutateApi } from "@/lib/http/client";
import { reporterCanCancel, type Role } from "@/modules/tickets/domain";

type Option = { id: string; code?: string; name: string; type?: string; vendor_id?: string | null; building_names?: string; category_names?: string };

function ActionForm({ title, children, onSubmit, pending, disabled = false, tone = "secondary" }: {
  title: string;
  children: ReactNode;
  onSubmit: (data: FormData, form: HTMLFormElement) => void;
  pending: boolean;
  /** The form cannot be sent yet, for example when no handler can be chosen. */
  disabled?: boolean;
  /** "danger" for actions that end the ticket. */
  tone?: "secondary" | "danger";
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget), event.currentTarget);
  }
  return <form aria-label={title} className="grid gap-3 border-t border-[var(--border)] pt-5 first:border-0 first:pt-0" onSubmit={submit}>
    <h3 className="font-semibold">{title}</h3>{children}
    <button className={`button ${tone === "danger" ? "button-danger" : "button-secondary"} justify-self-start`} disabled={pending || disabled} type="submit">{pending ? "Memproses…" : title}</button>
  </form>;
}

export function TicketActions({
  role, recordsWork = false, verifiesOwnResult = false, duplicateOptions = [], ticketId, status, version, buildingId, categoryId, serviceDomainId, pendingResolutionId, originType, targetAt,
}: {
  role: Role;
  /** True when the viewer is the active handler (PRD BR-011): the assigned technician, or a coordinator for vendor work. */
  recordsWork?: boolean;
  /** True when the service requires a second coordinator and this one recorded the pending result. */
  verifiesOwnResult?: boolean;
  /** Open reports suggested as the main one when marking a duplicate (PRD FR-022). */
  duplicateOptions?: Array<{ id: string; ticket_number: string; title: string; status: string }>;
  ticketId: string; status: string; version: number; buildingId?: string; categoryId?: string; serviceDomainId?: string; pendingResolutionId?: string; originType?: string; targetAt?: string;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [categories, setCategories] = useState<Option[]>([]);
  const [technicians, setTechnicians] = useState<Option[]>([]);
  const [referenceLoaded, setReferenceLoaded] = useState(false);
  const [vendors, setVendors] = useState<Option[]>([]);
  const [handlerType, setHandlerType] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [resultPhotos, setResultPhotos] = useState<PickedPhoto[]>([]);
  const [uploadProgress, setUploadProgress] = useState("");
  // A retry after a failed submission reuses photos that already reached storage.
  const uploadedPhotos = useRef(new Map<File, string>());

  useEffect(() => {
    if (role !== "COORDINATOR") return;
    const technicianParams = new URLSearchParams({ entity: "technicians" });
    if (buildingId) technicianParams.set("building_id", buildingId);
    if (categoryId) technicianParams.set("ticket_category_id", categoryId);
    const technicianRequest = categoryId
      ? getApi<{ items: Option[] }>(`/api/v1/reference-data?${technicianParams}`)
      : Promise.resolve({ items: [] as Option[] });
    const categoryParams = new URLSearchParams({ entity: "ticket-categories" });
    if (serviceDomainId) categoryParams.set("service_domain_id", serviceDomainId);
    Promise.all([
      getApi<{ items: Option[] }>(`/api/v1/reference-data?${categoryParams}`),
      technicianRequest,
      getApi<{ items: Option[] }>("/api/v1/reference-data?entity=vendors"),
    ]).then(([categoryData, technicianData, vendorData]) => {
      setCategories(categoryData.items); setTechnicians(technicianData.items); setVendors(vendorData.items); setReferenceLoaded(true);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Data referensi gagal dimuat."));
  }, [role, buildingId, categoryId, serviceDomainId]);

  /** Asks first when `question` is given; clears the form only after the server accepted it. */
  async function run(form: HTMLFormElement, request: () => Promise<unknown>, success: string, question?: ConfirmOptions) {
    if (question && !(await confirm(question))) return;
    setPending(true); setError(undefined); setMessage(undefined);
    try { await request(); form.reset(); setMessage(success); router.refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Tindakan gagal."); }
    finally { setPending(false); }
  }

  const transition = (form: HTMLFormElement, action: string, extra: Record<string, unknown> = {}, question?: ConfirmOptions) =>
    run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/transitions`, { action, expected_version: version, ...extra }), "Status berhasil diperbarui.", question);
  const internalTechnicians = technicians.filter((item) => item.type === "INTERNAL");

  async function submitResolution(data: FormData) {
    try {
      const attachmentIds: string[] = [];
      for (const [index, photo] of resultPhotos.entries()) {
        setUploadProgress(`Mengunggah foto ${index + 1} dari ${resultPhotos.length}…`);
        let id = uploadedPhotos.current.get(photo.file);
        if (!id) {
          id = await uploadPhoto(photo.file, "RESOLUTION", { ticketId });
          uploadedPhotos.current.set(photo.file, id);
        }
        attachmentIds.push(id);
      }
      setUploadProgress("Menyimpan hasil…");
      await mutateApi(`/api/v1/tickets/${ticketId}/resolutions`, {
        finding: data.get("finding") || null,
        action_summary: data.get("action_summary"),
        test_result: data.get("test_result"),
        no_photo_reason: attachmentIds.length ? null : data.get("no_photo_reason"),
        occurred_at: new Date().toISOString(),
        attachment_ids: attachmentIds,
        expected_version: version,
      });
      releasePhotos(resultPhotos);
      setResultPhotos([]);
      uploadedPhotos.current.clear();
    } finally {
      setUploadProgress("");
    }
  }

  return <section className="panel p-5" aria-labelledby="actions-title">
    <h2 id="actions-title" className="card-title text-lg"><Lightning aria-hidden="true" className="card-title-icon" size={20} />Tindakan tersedia</h2>
    <div className="mt-5 grid gap-5">
      {role === "COORDINATOR" && status === "SUBMITTED" ? <>
        <ActionForm title="Triage laporan" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "TRIAGE", category_id: data.get("category_id"), priority: data.get("priority"), expected_version: version }), "Laporan berhasil ditriage.")}>
          <select aria-label="Kategori" className="form-control" name="category_id" required><option value="">Pilih kategori</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
          <select aria-label="Prioritas" className="form-control" name="priority" required><option value="">Pilih prioritas</option><option value="LOW">Rendah</option><option value="MEDIUM">Sedang</option><option value="HIGH">Tinggi</option><option value="CRITICAL">Kritis</option></select>
        </ActionForm>
        {originType !== "READINESS" ? <ActionForm title="Minta informasi" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "REQUEST_INFORMATION", question: data.get("question"), expected_version: version }), "Permintaan informasi dikirim.")}>
          <textarea aria-label="Informasi yang diperlukan" className="form-control min-h-24" name="question" required placeholder="Informasi apa yang masih diperlukan?" />
        </ActionForm> : null}
        <ActionForm title="Tandai duplikat" tone="danger" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/duplicate`, { duplicate_of_ticket_number: data.get("duplicate_of_ticket_number"), reason: data.get("reason"), expected_version: version }), "Laporan ditandai duplikat dan pelapor diberi tahu.", {
          title: "Tandai sebagai duplikat?",
          body: "Laporan ini ditolak dan dirujuk ke laporan utama. Pelapor hanya melihat nomor, judul, dan status laporan utama, lalu dapat memilih untuk mengikutinya.",
          confirmLabel: "Tandai duplikat",
          tone: "danger",
        })}>
          <label className="sr-only" htmlFor="duplicate-of">Nomor laporan utama</label>
          <input autoComplete="off" className="form-control" id="duplicate-of" list="duplicate-options" name="duplicate_of_ticket_number" placeholder="SIPEKA-2026-000123" required />
          <datalist id="duplicate-options">{duplicateOptions.map((item) => <option key={item.id} value={item.ticket_number}>{item.title}</option>)}</datalist>
          {duplicateOptions.length ? <p className="text-sm text-[var(--foreground-muted)]">Saran: laporan aktif di lokasi atau kategori yang sama — {duplicateOptions.slice(0, 3).map((item) => `${item.ticket_number} (${item.title})`).join(", ")}{duplicateOptions.length > 3 ? ", …" : ""}.</p> : null}
          <textarea aria-label="Alasan duplikat" className="form-control min-h-20" name="reason" required placeholder="Mengapa laporan ini sama dengan laporan utama?" />
        </ActionForm>
        <ActionForm title="Tolak laporan" tone="danger" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "REJECT", reason: data.get("reason"), expected_version: version }), "Laporan ditolak dengan alasan tercatat.", {
          title: "Tolak laporan ini?",
          body: "Laporan berakhir dan pelapor menerima alasan penolakan. Tindakan ini tidak dapat dibatalkan.",
          confirmLabel: "Tolak laporan",
          tone: "danger",
        })}><textarea aria-label="Alasan penolakan" className="form-control min-h-24" name="reason" required placeholder="Alasan penolakan" /></ActionForm>
      </> : null}

      {role === "REPORTER" && status === "NEED_INFORMATION" ? <ActionForm title="Kirim informasi" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/information`, { body: data.get("body"), expected_version: version, attachment_ids: [] }), "Informasi tambahan dikirim.")}>
        <textarea aria-label="Informasi tambahan" className="form-control min-h-28" name="body" required placeholder="Lengkapi informasi yang diminta" />
      </ActionForm> : null}

      {role === "COORDINATOR" && ["TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING"].includes(status) ? <ActionForm title={status === "TRIAGED" ? "Tetapkan pelaksana" : "Ganti pelaksana"} pending={pending} disabled={handlerType === "INTERNAL" && (!referenceLoaded || internalTechnicians.length === 0)} onSubmit={(data, form) => {
        const body = handlerType === "INTERNAL"
          ? { handler_type: "INTERNAL", internal_technician_id: data.get("internal_id"), reason: data.get("reason") || undefined, expected_version: version }
          : { handler_type: "EXTERNAL", vendor_id: data.get("vendor_id"), external_technician_id: null, reason: data.get("reason") || undefined, expected_version: version };
        void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/assignments`, body), "Pelaksana berhasil ditetapkan.", status === "TRIAGED" ? undefined : {
          title: "Ganti pelaksana?",
          body: "Penugasan saat ini diakhiri dan pelaksana sebelumnya diberi tahu. Catatan pekerjaannya tetap tersimpan.",
          confirmLabel: "Ganti pelaksana",
        });
      }}>
        <select aria-label="Jenis pelaksana" className="form-control" value={handlerType} onChange={(event) => setHandlerType(event.target.value as "INTERNAL" | "EXTERNAL")}><option value="INTERNAL">Teknisi internal</option><option value="EXTERNAL">Vendor</option></select>
        {handlerType === "INTERNAL" && referenceLoaded && internalTechnicians.length === 0 ? <div className="alert alert-warning grid gap-2" role="status">
          <p><strong>Tidak ada teknisi internal untuk laporan ini.</strong> Belum ada teknisi aktif yang cakupannya mencakup gedung dan bidang laporan ini.</p>
          <p>Tugaskan ke vendor, atau minta Administrator menambah cakupan teknisi di <strong>Administrasi → Data induk → Teknisi → Atur gedung &amp; bidang</strong>, lalu muat ulang halaman ini.</p>
          <button className="button button-secondary button-compact justify-self-start" onClick={() => setHandlerType("EXTERNAL")} type="button">Tugaskan ke vendor</button>
        </div>
          : handlerType === "INTERNAL" ? <select aria-label="Teknisi" className="form-control" disabled={!referenceLoaded} name="internal_id" required><option value="">{referenceLoaded ? "Pilih teknisi sesuai gedung & bidang" : "Memuat daftar teknisi…"}</option>{internalTechnicians.map((item) => <option value={item.id} key={item.id}>{item.name} — {item.building_names} / {item.category_names}</option>)}</select>
          : <select aria-label="Vendor" className="form-control" name="vendor_id" required><option value="">Pilih vendor</option>{vendors.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>}
        <input aria-label={status === "TRIAGED" ? "Catatan penugasan" : "Alasan pergantian"} className="form-control" name="reason" placeholder={status === "TRIAGED" ? "Catatan penugasan (opsional)" : "Alasan pergantian (wajib)"} required={status !== "TRIAGED"} />
      </ActionForm> : null}

      {!recordsWork && (role === "TECHNICIAN" || role === "COORDINATOR") && ["ASSIGNED", "IN_PROGRESS", "WAITING"].includes(status) ? <p className="text-sm text-[var(--foreground-muted)]">{role === "COORDINATOR"
        ? "Pekerjaan teknisi internal dimulai, dicatat, dan diajukan oleh teknisi yang ditugaskan. Ganti pelaksana bila teknisi berhalangan."
        : "Penugasan ini tidak lagi menjadi tanggung jawab Anda."}</p> : null}

      {recordsWork && status === "ASSIGNED" ?
        <ActionForm title="Mulai pekerjaan" pending={pending} onSubmit={(_data, form) => void transition(form, "START")}><p className="text-sm text-[var(--foreground-muted)]">Waktu mulai pertama akan dicatat oleh server.</p></ActionForm> : null}

      {recordsWork && status === "IN_PROGRESS" ? <>
        <ActionForm title="Catat progres" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/work-logs`, { event_type: data.get("event_type"), visibility: data.get("visibility"), description: data.get("description"), occurred_at: new Date().toISOString(), attachment_ids: [] }), "Catatan pekerjaan tersimpan.")}>
          <select aria-label="Jenis catatan" className="form-control" name="event_type"><option value="INSPECTION">Pemeriksaan</option><option value="PROGRESS">Progres</option><option value="ACTION">Tindakan</option></select>
          <select aria-label="Visibilitas" className="form-control" name="visibility"><option value="PUBLIC">Dapat dilihat pelapor</option><option value="INTERNAL">Internal tim</option></select>
          <textarea aria-label="Uraian pekerjaan" className="form-control min-h-24" name="description" required placeholder="Apa yang ditemukan atau dikerjakan?" />
        </ActionForm>
        <ActionForm title="Tunda pekerjaan" pending={pending} onSubmit={(data, form) => void transition(form, "WAIT", { reason_code: data.get("reason_code"), description: data.get("description") })}>
          <select aria-label="Alasan penundaan" className="form-control" name="reason_code"><option value="PART">Menunggu suku cadang</option><option value="ACCESS">Menunggu akses</option><option value="VENDOR_SCHEDULE">Jadwal vendor</option><option value="OTHER">Lainnya</option></select>
          <textarea aria-label="Penjelasan kendala" className="form-control min-h-20" name="description" required placeholder="Jelaskan kendalanya" />
        </ActionForm>
        <ActionForm title="Ajukan hasil" pending={pending} onSubmit={(data, form) => void run(form, () => submitResolution(data), "Hasil diajukan untuk verifikasi.", {
          title: "Ajukan hasil untuk verifikasi?",
          body: resultPhotos.length
            ? `Koordinator akan memeriksa hasil ini beserta ${resultPhotos.length} foto bukti sebelum laporan ditutup, atau mengembalikannya bila perlu perbaikan.`
            : "Koordinator akan memeriksa hasil ini sebelum laporan ditutup, atau mengembalikannya bila perlu perbaikan.",
          confirmLabel: "Ajukan hasil",
        })}>
          <textarea aria-label="Temuan atau penyebab" className="form-control" name="finding" placeholder="Temuan / penyebab (opsional)" />
          <textarea aria-label="Tindakan yang dilakukan" className="form-control" name="action_summary" required placeholder="Tindakan yang dilakukan" />
          <textarea aria-label="Hasil uji fungsi" className="form-control" name="test_result" required placeholder="Hasil uji fungsi" />
          <PhotoPicker
            disabled={pending}
            hint="Foto kondisi setelah diperbaiki, maksimal 3. Foto besar dari kamera diperkecil otomatis. Hindari wajah dan dokumen pribadi."
            id={`result-photos-${ticketId}`}
            label="Foto bukti hasil"
            onChange={setResultPhotos}
            photos={resultPhotos}
          />
          {resultPhotos.length ? null : <input aria-label="Alasan tanpa foto hasil" className="form-control" name="no_photo_reason" required minLength={3} placeholder="Tanpa foto? Tulis alasannya" />}
          {uploadProgress ? <p className="text-sm text-[var(--foreground-muted)]" role="status">{uploadProgress}</p> : null}
        </ActionForm>
      </> : null}

      {recordsWork && status === "WAITING" ? <ActionForm title="Lanjutkan pekerjaan" pending={pending} onSubmit={(data, form) => void transition(form, "RESUME", { description: data.get("description") })}>
        <textarea aria-label="Alasan dilanjutkan" className="form-control min-h-20" name="description" required placeholder="Apa yang memungkinkan pekerjaan dilanjutkan?" />
      </ActionForm> : null}

      {role === "COORDINATOR" && status === "RESOLVED" && pendingResolutionId && verifiesOwnResult ? <div className="grid gap-2">
        <h3 className="font-semibold">Verifikasi hasil</h3>
        <p className="alert alert-info">Hasil ini Anda catat sendiri. Sesuai aturan layanan, verifikasi dilakukan Koordinator lain, yang sudah menerima notifikasinya. Bila tidak ada Koordinator lain, minta Administrator menonaktifkan aturan ini di halaman Layanan.</p>
      </div> : null}

      {role === "COORDINATOR" && status === "RESOLVED" && pendingResolutionId && !verifiesOwnResult ? <ActionForm title="Simpan verifikasi" pending={pending} onSubmit={(data, form) => {
        const accepted = data.get("decision") === "ACCEPTED";
        void run(form, () => mutateApi(`/api/v1/resolutions/${pendingResolutionId}/verifications`, { decision: data.get("decision"), notes: data.get("notes"), verified_at: new Date().toISOString(), expected_version: version }), "Keputusan verifikasi tersimpan.", accepted ? {
          title: "Terima hasil dan tutup laporan?",
          body: "Laporan ditutup dan pelapor diberi tahu. Laporan yang sudah ditutup tidak dapat dibuka kembali.",
          confirmLabel: "Terima dan tutup",
        } : undefined);
      }}>
        <select aria-label="Keputusan verifikasi" className="form-control" name="decision"><option value="ACCEPTED">Terima dan tutup laporan</option><option value="RETURNED">Kembalikan untuk dikerjakan</option></select>
        <textarea aria-label="Dasar pemeriksaan" className="form-control min-h-24" name="notes" required placeholder="Dasar pemeriksaan" />
      </ActionForm> : null}

      {role === "COORDINATOR" && targetAt && !["CLOSED", "REJECTED", "CANCELLED"].includes(status) ? <ActionForm title="Ubah target selesai" pending={pending} onSubmit={(data, form) => void run(form, () => mutateApi(`/api/v1/tickets/${ticketId}/service-target`, { target_due_at: campusLocalToIso(data.get("target_due_at")), reason: data.get("reason"), expected_version: version }), "Target selesai diperbarui dan pihak terkait diberi tahu.")}>
        <label className="sr-only" htmlFor="target-due-at">Target selesai baru (WIB)</label>
        <input className="form-control" defaultValue={campusLocalValue(targetAt)} id="target-due-at" name="target_due_at" required type="datetime-local" />
        <textarea aria-label="Alasan perubahan target" className="form-control min-h-20" minLength={5} name="reason" required placeholder="Alasan perubahan target, misalnya menunggu suku cadang dari vendor" />
      </ActionForm> : null}

      {(role === "REPORTER" && reporterCanCancel(status)) || (role === "COORDINATOR" && !["CLOSED", "REJECTED", "CANCELLED", "RESOLVED"].includes(status)) ? <ActionForm title="Batalkan laporan" tone="danger" pending={pending} onSubmit={(data, form) => void transition(form, "CANCEL", { reason: data.get("reason") }, {
        title: "Batalkan laporan ini?",
        body: "Laporan berakhir dan tidak dapat dilanjutkan. Pihak terkait menerima alasan pembatalan.",
        confirmLabel: "Batalkan laporan",
        tone: "danger",
      })}>
        <textarea aria-label="Alasan pembatalan" className="form-control min-h-20" name="reason" required placeholder="Alasan pembatalan" />
      </ActionForm> : null}

      {["CLOSED", "REJECTED", "CANCELLED"].includes(status) ? <p className="text-sm text-[var(--foreground-muted)]">Laporan sudah berakhir; tidak ada tindakan operasional lanjutan.</p> : null}
    </div>
    {message ? <p className="alert alert-info mt-5" role="status">{message}</p> : null}
    {error ? <p className="alert alert-error mt-5" role="alert">{error}</p> : null}
    {confirmDialog}
  </section>;
}
