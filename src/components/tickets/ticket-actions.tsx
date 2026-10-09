"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { getApi, mutateApi } from "@/lib/http/client";
import type { Role } from "@/modules/tickets/domain";

type Option = { id: string; code?: string; name: string; type?: string; vendor_id?: string | null; building_names?: string; category_names?: string };

function ActionForm({ title, children, onSubmit, pending }: {
  title: string; children: ReactNode; onSubmit: (event: FormEvent<HTMLFormElement>) => void; pending: boolean;
}) {
  return <form className="grid gap-3 border-t border-[var(--border)] pt-5 first:border-0 first:pt-0" onSubmit={onSubmit}>
    <h3 className="font-semibold">{title}</h3>{children}
    <button className="button button-secondary justify-self-start" disabled={pending} type="submit">{pending ? "Memproses…" : title}</button>
  </form>;
}

export function TicketActions({
  role, ticketId, status, version, buildingId, categoryId, serviceDomainId, pendingResolutionId, originType,
}: { role: Role; ticketId: string; status: string; version: number; buildingId?: string; categoryId?: string; serviceDomainId?: string; pendingResolutionId?: string; originType?: string }) {
  const router = useRouter();
  const [categories, setCategories] = useState<Option[]>([]);
  const [technicians, setTechnicians] = useState<Option[]>([]);
  const [vendors, setVendors] = useState<Option[]>([]);
  const [handlerType, setHandlerType] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();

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
      setCategories(categoryData.items); setTechnicians(technicianData.items); setVendors(vendorData.items);
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Data referensi gagal dimuat."));
  }, [role, buildingId, categoryId, serviceDomainId]);

  async function run(action: () => Promise<unknown>, success: string) {
    setPending(true); setError(undefined); setMessage(undefined);
    try { await action(); setMessage(success); router.refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Tindakan gagal."); }
    finally { setPending(false); }
  }

  function fields(event: FormEvent<HTMLFormElement>) { return new FormData(event.currentTarget); }
  const transition = (action: string, extra: Record<string, unknown> = {}) =>
    run(() => mutateApi(`/api/v1/tickets/${ticketId}/transitions`, { action, expected_version: version, ...extra }), "Status berhasil diperbarui.");

  return <section className="panel p-5" aria-labelledby="actions-title">
    <h2 id="actions-title" className="text-lg font-semibold">Tindakan tersedia</h2>
    <div className="mt-5 grid gap-5">
      {role === "COORDINATOR" && status === "SUBMITTED" ? <>
        <ActionForm title="Triage laporan" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void run(() => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "TRIAGE", category_id: data.get("category_id"), priority: data.get("priority"), expected_version: version }), "Laporan berhasil ditriage.");
        }}>
          <select className="form-control" name="category_id" required><option value="">Pilih kategori</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
          <select className="form-control" name="priority" required><option value="">Pilih prioritas</option><option value="LOW">Rendah</option><option value="MEDIUM">Sedang</option><option value="HIGH">Tinggi</option><option value="CRITICAL">Kritis</option></select>
        </ActionForm>
        {originType !== "READINESS" ? <ActionForm title="Minta informasi" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void run(() => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "REQUEST_INFORMATION", question: data.get("question"), expected_version: version }), "Permintaan informasi dikirim.");
        }}><textarea className="form-control min-h-24" name="question" required placeholder="Informasi apa yang masih diperlukan?" /></ActionForm> : null}
        <ActionForm title="Tolak laporan" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void run(() => mutateApi(`/api/v1/tickets/${ticketId}/triage`, { action: "REJECT", reason: data.get("reason"), expected_version: version }), "Laporan ditolak dengan alasan tercatat.");
        }}><textarea className="form-control min-h-24" name="reason" required placeholder="Alasan penolakan" /></ActionForm>
      </> : null}

      {role === "REPORTER" && status === "NEED_INFORMATION" ? <ActionForm title="Kirim informasi" pending={pending} onSubmit={(event) => {
        event.preventDefault(); const data = fields(event);
        void run(() => mutateApi(`/api/v1/tickets/${ticketId}/information`, { body: data.get("body"), expected_version: version, attachment_ids: [] }), "Informasi tambahan dikirim.");
      }}><textarea className="form-control min-h-28" name="body" required placeholder="Lengkapi informasi yang diminta" /></ActionForm> : null}

      {role === "COORDINATOR" && ["TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING"].includes(status) ? <ActionForm title={status === "TRIAGED" ? "Tetapkan pelaksana" : "Ganti pelaksana"} pending={pending} onSubmit={(event) => {
        event.preventDefault(); const data = fields(event);
        const body = handlerType === "INTERNAL"
          ? { handler_type: "INTERNAL", internal_technician_id: data.get("internal_id"), reason: data.get("reason") || undefined, expected_version: version }
          : { handler_type: "EXTERNAL", vendor_id: data.get("vendor_id"), external_technician_id: null, reason: data.get("reason") || undefined, expected_version: version };
        void run(() => mutateApi(`/api/v1/tickets/${ticketId}/assignments`, body), "Pelaksana berhasil ditetapkan.");
      }}>
        <select className="form-control" value={handlerType} onChange={(event) => setHandlerType(event.target.value as "INTERNAL" | "EXTERNAL")}><option value="INTERNAL">Teknisi internal</option><option value="EXTERNAL">Vendor</option></select>
        {handlerType === "INTERNAL" ? <><select className="form-control" name="internal_id" required><option value="">Pilih teknisi sesuai gedung &amp; bidang</option>{technicians.filter((item) => item.type === "INTERNAL").map((item) => <option value={item.id} key={item.id}>{item.name} — {item.building_names} / {item.category_names}</option>)}</select>{technicians.filter((item) => item.type === "INTERNAL").length === 0 ? <p className="text-sm text-[var(--foreground-muted)]">Belum ada teknisi aktif yang mencakup gedung dan kategori laporan ini. Admin perlu mengatur scope teknisi terlebih dahulu.</p> : null}</>
          : <select className="form-control" name="vendor_id" required><option value="">Pilih vendor</option>{vendors.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>}
        <input className="form-control" name="reason" placeholder={status === "TRIAGED" ? "Catatan penugasan (opsional)" : "Alasan pergantian (wajib)"} required={status !== "TRIAGED"} />
      </ActionForm> : null}

      {(role === "TECHNICIAN" || role === "COORDINATOR") && status === "ASSIGNED" ?
        <ActionForm title="Mulai pekerjaan" pending={pending} onSubmit={(event) => { event.preventDefault(); void transition("START"); }}><p className="text-sm text-[var(--foreground-muted)]">Waktu mulai pertama akan dicatat oleh server.</p></ActionForm> : null}

      {(role === "TECHNICIAN" || role === "COORDINATOR") && status === "IN_PROGRESS" ? <>
        <ActionForm title="Catat progres" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void run(() => mutateApi(`/api/v1/tickets/${ticketId}/work-logs`, { event_type: data.get("event_type"), visibility: data.get("visibility"), description: data.get("description"), occurred_at: new Date().toISOString(), attachment_ids: [] }), "Catatan pekerjaan tersimpan.");
        }}>
          <select className="form-control" name="event_type"><option value="INSPECTION">Pemeriksaan</option><option value="PROGRESS">Progres</option><option value="ACTION">Tindakan</option></select>
          <select className="form-control" name="visibility"><option value="PUBLIC">Dapat dilihat pelapor</option><option value="INTERNAL">Internal tim</option></select>
          <textarea className="form-control min-h-24" name="description" required placeholder="Apa yang ditemukan atau dikerjakan?" />
        </ActionForm>
        <ActionForm title="Tunda pekerjaan" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void transition("WAIT", { reason_code: data.get("reason_code"), description: data.get("description") });
        }}><select className="form-control" name="reason_code"><option value="PART">Menunggu suku cadang</option><option value="ACCESS">Menunggu akses</option><option value="VENDOR_SCHEDULE">Jadwal vendor</option><option value="OTHER">Lainnya</option></select><textarea className="form-control min-h-20" name="description" required placeholder="Jelaskan kendalanya" /></ActionForm>
        <ActionForm title="Ajukan hasil" pending={pending} onSubmit={(event) => {
          event.preventDefault(); const data = fields(event);
          void run(() => mutateApi(`/api/v1/tickets/${ticketId}/resolutions`, { finding: data.get("finding") || null, action_summary: data.get("action_summary"), test_result: data.get("test_result"), no_photo_reason: data.get("no_photo_reason"), occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: version }), "Hasil diajukan untuk verifikasi.");
        }}><textarea className="form-control" name="finding" placeholder="Temuan / penyebab (opsional)" /><textarea className="form-control" name="action_summary" required placeholder="Tindakan yang dilakukan" /><textarea className="form-control" name="test_result" required placeholder="Hasil uji fungsi" /><input className="form-control" name="no_photo_reason" required placeholder="Alasan tidak menyertakan foto hasil" /></ActionForm>
      </> : null}

      {(role === "TECHNICIAN" || role === "COORDINATOR") && status === "WAITING" ? <ActionForm title="Lanjutkan pekerjaan" pending={pending} onSubmit={(event) => {
        event.preventDefault(); const data = fields(event); void transition("RESUME", { description: data.get("description") });
      }}><textarea className="form-control min-h-20" name="description" required placeholder="Apa yang memungkinkan pekerjaan dilanjutkan?" /></ActionForm> : null}

      {role === "COORDINATOR" && status === "RESOLVED" && pendingResolutionId ? <ActionForm title="Simpan verifikasi" pending={pending} onSubmit={(event) => {
        event.preventDefault(); const data = fields(event);
        void run(() => mutateApi(`/api/v1/resolutions/${pendingResolutionId}/verifications`, { decision: data.get("decision"), notes: data.get("notes"), verified_at: new Date().toISOString(), expected_version: version }), "Keputusan verifikasi tersimpan.");
      }}><select className="form-control" name="decision"><option value="ACCEPTED">Terima dan tutup ticket</option><option value="RETURNED">Kembalikan untuk dikerjakan</option></select><textarea className="form-control min-h-24" name="notes" required placeholder="Dasar pemeriksaan" /></ActionForm> : null}

      {(role === "REPORTER" && ["SUBMITTED", "NEED_INFORMATION"].includes(status)) || (role === "COORDINATOR" && !["CLOSED", "REJECTED", "CANCELLED", "RESOLVED"].includes(status)) ? <ActionForm title="Batalkan laporan" pending={pending} onSubmit={(event) => {
        event.preventDefault(); const data = fields(event); void transition("CANCEL", { reason: data.get("reason") });
      }}><textarea className="form-control min-h-20" name="reason" required placeholder="Alasan pembatalan" /></ActionForm> : null}

      {["CLOSED", "REJECTED", "CANCELLED"].includes(status) ? <p className="text-sm text-[var(--foreground-muted)]">Ticket sudah terminal; tidak ada tindakan operasional lanjutan.</p> : null}
    </div>
    {message ? <p className="alert alert-info mt-5" role="status">{message}</p> : null}
    {error ? <p className="alert alert-error mt-5" role="alert">{error}</p> : null}
  </section>;
}
