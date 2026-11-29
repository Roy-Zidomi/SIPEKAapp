"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { ClientApiError, getApi, mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";
import { KnownIssues } from "@/components/announcements/announcement-views";
import { RoomOpenTickets } from "@/components/tickets/room-open-tickets";
import { announcementApplies, type Announcement } from "@/modules/announcements/model";

type Option = { id: string; code: string; name: string; room_id?: string; building_id?: string };
type ReferenceResponse = { items: Option[] };
type Related = { id: string; ticket_number: string; title: string; room_id: string | null; building_id: string | null };
const followUpTitle = (title: string) => `Lanjutan: ${title}`.slice(0, 160);

/**
 * With `related`, the report is a follow-up: location and title start from the earlier ticket.
 * `initialLocation` preselects a room, for example when the report starts from a room's QR code.
 */
export function NewTicketForm({ related, initialLocation, announcements = [], facilityDomainId = null }: {
  related?: Related | null;
  initialLocation?: { room_id: string; building_id: string } | null;
  /** Announcements in force; those for the chosen building, or campus-wide for facilities, are shown. */
  announcements?: Announcement[];
  facilityDomainId?: string | null;
}) {
  const router = useRouter();
  const [buildings, setBuildings] = useState<Option[]>([]);
  const [rooms, setRooms] = useState<Option[]>([]);
  const [facilities, setFacilities] = useState<Option[]>([]);
  const [buildingId, setBuildingId] = useState(related?.building_id ?? initialLocation?.building_id ?? "");
  const [roomId, setRoomId] = useState(related?.room_id ?? initialLocation?.room_id ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    getApi<ReferenceResponse>("/api/v1/reference-data?entity=buildings").then((data) => setBuildings(data.items)).catch((caught) => setError(caught.message));
  }, []);

  useEffect(() => {
    if (!buildingId) return;
    getApi<ReferenceResponse>(`/api/v1/reference-data?entity=rooms&parent_id=${encodeURIComponent(buildingId)}`)
      .then((data) => setRooms(data.items)).catch((caught) => setError(caught.message));
  }, [buildingId]);

  useEffect(() => {
    if (!roomId) return;
    getApi<ReferenceResponse>(`/api/v1/reference-data?entity=facilities&parent_id=${roomId}`)
      .then((data) => setFacilities(data.items)).catch((caught) => setError(caught.message));
  }, [roomId]);

  async function upload(file: File) {
    const intent = await mutateApi<{
      attachment: { id: string; bucket: string };
      upload: { path: string; token: string };
    }>("/api/v1/attachments/upload-intents", {
      purpose: "REPORT", mime_type: file.type, size_bytes: file.size,
    });
    const supabase = createBrowserSupabaseClient();
    const { error: uploadError } = await supabase.storage
      .from(intent.attachment.bucket)
      .uploadToSignedUrl(intent.upload.path, intent.upload.token, file, { contentType: file.type });
    if (uploadError) throw new Error("Foto gagal diunggah. Coba kembali.");
    await mutateApi(`/api/v1/attachments/${intent.attachment.id}/complete`, {});
    return intent.attachment.id;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setError(undefined);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const attachmentIds: string[] = [];
      for (let index = 0; index < files.length; index += 1) {
        setProgress(`Mengunggah foto ${index + 1} dari ${files.length}…`);
        attachmentIds.push(await upload(files[index]));
      }
      setProgress("Menyimpan laporan…");
      const ticket = await mutateApi<{ id: string }>("/api/v1/tickets", {
        room_id: roomId,
        facility_id: form.get("facility_id") || null,
        title: form.get("title"),
        description: form.get("description"),
        urgent_flag: form.get("urgent_flag") === "on",
        related_ticket_id: related?.id ?? null,
        attachment_ids: attachmentIds,
      });
      router.push(`/app/tickets/${ticket.id}?created=1`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ClientApiError || caught instanceof Error ? caught.message : "Laporan gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false); setProgress("");
    }
  }

  function chooseFiles(list: FileList | null) {
    const selected = Array.from(list ?? []);
    if (selected.length > 3 || selected.some((file) => file.size > 2_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError("Pilih maksimal 3 foto JPG, PNG, atau WebP; masing-masing paling besar 2 MB.");
      return;
    }
    setError(undefined); setFiles(selected);
  }

  return (
    <form className="panel grid gap-6 p-5 sm:p-7" onSubmit={submit}>
      {related ? <p className="alert alert-info">Laporan lanjutan dari <strong>{related.ticket_number}</strong>. Lokasi dan judul diisi dari laporan sebelumnya; jelaskan apa yang terjadi lagi.</p> : null}
      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label className="form-label" htmlFor="building_id">Gedung *</label>
          <select className="form-control" id="building_id" value={buildingId} onChange={(event) => {
            setBuildingId(event.target.value);
            setRoomId("");
            setRooms([]);
            setFacilities([]);
          }} required>
            <option value="">Pilih gedung</option>
            {buildings.map((building) => <option value={building.id} key={building.id}>{building.code} — {building.name}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="room_id">Ruangan / area *</label>
          <select className="form-control" id="room_id" value={roomId} onChange={(event) => {
            setRoomId(event.target.value);
            setFacilities([]);
          }} disabled={!buildingId} required>
            <option value="">Pilih ruangan atau area</option>
            {rooms.map((room) => <option value={room.id} key={room.id}>{room.code} — {room.name}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="facility_id">Fasilitas (opsional)</label>
          <select className="form-control" id="facility_id" name="facility_id" disabled={!roomId}>
            <option value="">Tidak tahu / bukan aset tertentu</option>
            {facilities.map((facility) => <option value={facility.id} key={facility.id}>{facility.code} — {facility.name}</option>)}
          </select>
        </div>
      </div>
      <KnownIssues items={announcements.filter((item) => announcementApplies(item, { buildingId, serviceDomainId: facilityDomainId }))} viewerRole="REPORTER" />
      {roomId && !related ? <RoomOpenTickets roomId={roomId} /> : null}
      <div>
        <label className="form-label" htmlFor="title">Ringkasan masalah *</label>
        <input className="form-control" defaultValue={related ? followUpTitle(related.title) : undefined} id="title" name="title" minLength={5} maxLength={160} required placeholder="Contoh: AC tidak mengeluarkan udara dingin" />
      </div>
      <div>
        <label className="form-label" htmlFor="description">Gejala dan kondisi *</label>
        <textarea className="form-control min-h-36 resize-y" id="description" name="description" minLength={10} maxLength={5000} required placeholder="Jelaskan apa yang terlihat, sejak kapan, dan dampaknya." />
      </div>
      <div>
        <label className="form-label" htmlFor="photos">Foto (opsional)</label>
        <input className="form-control" id="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => chooseFiles(event.target.files)} />
        <p className="mt-2 text-xs text-[var(--foreground-muted)]">Maksimal 3 foto, 2 MB per foto. Jangan unggah wajah atau dokumen pribadi.</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input className="mt-1 size-4" type="checkbox" name="urgent_flag" />
        <span><strong>Terindikasi mendesak.</strong> Tim tetap menentukan prioritas akhir setelah triage.</span>
      </label>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {progress ? <p className="alert alert-info" role="status">{progress}</p> : null}
      <div><button className="button button-primary" disabled={pending} type="submit">{pending ? "Memproses…" : "Kirim laporan"}</button></div>
    </form>
  );
}
