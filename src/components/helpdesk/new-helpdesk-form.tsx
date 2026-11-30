"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { KnownIssues } from "@/components/announcements/announcement-views";
import { ClientApiError, mutateApi } from "@/lib/http/client";
import { announcementApplies, type Announcement } from "@/modules/announcements/model";
import { showFieldErrors } from "@/lib/http/field-errors";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type Category = { id: string; name: string; requires_location: boolean; domain_name: string; service_domain_id: string };
type Room = { id: string; code: string; name: string; building_name: string; building_id: string };
type Related = { id: string; ticket_number: string; title: string; room_id: string | null; category_id: string | null };
const followUpTitle = (title: string) => `Lanjutan: ${title}`.slice(0, 160);

/** With `related`, the request is a follow-up: service, location and title start from the earlier ticket. */
/** `initialRoomId` preselects the location, for example when the request starts from a room's QR code. */
/** `announcements` are those in force; the ones for the chosen location and service are shown. */
export function NewHelpdeskForm({ categories, rooms, related, initialRoomId, announcements = [] }: { categories: Category[]; rooms: Room[]; related?: Related | null; initialRoomId?: string; announcements?: Announcement[] }) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories.some((category) => category.id === related?.category_id) ? related!.category_id! : "");
  const [roomId, setRoomId] = useState(related?.room_id ?? initialRoomId ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string>();
  const selectedCategory = categories.find((category) => category.id === categoryId);

  async function upload(file: File) {
    const intent = await mutateApi<{
      attachment: { id: string; bucket: string };
      upload: { path: string; token: string };
    }>("/api/v1/attachments/upload-intents", { purpose: "REPORT", mime_type: file.type, size_bytes: file.size });
    const supabase = createBrowserSupabaseClient();
    const { error: uploadError } = await supabase.storage
      .from(intent.attachment.bucket)
      .uploadToSignedUrl(intent.upload.path, intent.upload.token, file, { contentType: file.type });
    if (uploadError) throw new Error("Lampiran gagal diunggah. Coba kembali.");
    await mutateApi(`/api/v1/attachments/${intent.attachment.id}/complete`, {});
    return intent.attachment.id;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true); setError(undefined);
    try {
      const attachmentIds: string[] = [];
      for (let index = 0; index < files.length; index += 1) {
        setProgress(`Mengunggah lampiran ${index + 1} dari ${files.length}…`);
        attachmentIds.push(await upload(files[index]));
      }
      setProgress("Menyimpan permintaan…");
      const ticket = await mutateApi<{ id: string }>("/api/v1/helpdesk", {
        category_id: categoryId,
        room_id: form.get("room_id") || null,
        title: form.get("title"),
        description: form.get("description"),
        urgent_flag: form.get("urgent_flag") === "on",
        related_ticket_id: related?.id ?? null,
        attachment_ids: attachmentIds,
      });
      router.push(`/app/tickets/${ticket.id}?created=1`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ClientApiError || caught instanceof Error ? caught.message : "Permintaan helpdesk gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally { setPending(false); setProgress(""); }
  }

  function chooseFiles(list: FileList | null) {
    const selected = Array.from(list ?? []);
    if (selected.length > 3 || selected.some((file) => file.size > 2_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError("Pilih maksimal 3 lampiran JPG, PNG, atau WebP; masing-masing paling besar 2 MB.");
      return;
    }
    setError(undefined); setFiles(selected);
  }

  return <form className="panel grid gap-6 p-5 sm:p-7" onSubmit={submit}>
    {related ? <p className="alert alert-info">Permintaan lanjutan dari <strong>{related.ticket_number}</strong>. Data awal diisi dari permintaan sebelumnya; jelaskan apa yang terjadi lagi.</p> : null}
    <div><label className="form-label" htmlFor="helpdesk-category">Jenis layanan *</label><select className="form-control" id="helpdesk-category" required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Pilih jenis bantuan</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.domain_name} — {category.name}</option>)}</select></div>
    <div><label className="form-label" htmlFor="helpdesk-room">Lokasi {selectedCategory?.requires_location ? "*" : "(opsional)"}</label><select className="form-control" id="helpdesk-room" name="room_id" required={selectedCategory?.requires_location} value={roomId} onChange={(event) => setRoomId(event.target.value)}><option value="">{selectedCategory?.requires_location ? "Pilih lokasi masalah" : "Tidak terkait lokasi fisik"}</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.building_name} — {room.name} ({room.code})</option>)}</select><p className="mt-2 text-xs text-[var(--foreground-muted)]">Akun dan LMS dapat ditangani tanpa lokasi; jaringan atau perangkat memerlukan lokasi.</p></div>
    <KnownIssues viewerRole="REPORTER" items={announcements.filter((item) => announcementApplies(item, {
      buildingId: rooms.find((room) => room.id === roomId)?.building_id ?? null,
      serviceDomainId: selectedCategory?.service_domain_id ?? null,
    }))} />
    <div><label className="form-label" htmlFor="helpdesk-title">Ringkasan kendala *</label><input className="form-control" defaultValue={related ? followUpTitle(related.title) : undefined} id="helpdesk-title" maxLength={160} minLength={5} name="title" placeholder="Contoh: Tidak dapat masuk ke LMS" required /></div>
    <div><label className="form-label" htmlFor="helpdesk-description">Detail kendala *</label><textarea className="form-control min-h-36" id="helpdesk-description" maxLength={5000} minLength={10} name="description" placeholder="Jelaskan pesan kesalahan yang muncul, waktu kejadian, dan langkah yang sudah dicoba. Jangan sertakan kata sandi." required /></div>
    <div><label className="form-label" htmlFor="helpdesk-files">Tangkapan layar (opsional)</label><input className="form-control" id="helpdesk-files" accept="image/jpeg,image/png,image/webp" multiple type="file" onChange={(event) => chooseFiles(event.target.files)} /><p className="mt-2 text-xs text-[var(--foreground-muted)]">Hapus data pribadi dari tangkapan layar. Maksimal 3 file, 2 MB per file.</p></div>
    <label className="flex items-start gap-3 text-sm"><input className="mt-1 size-4" name="urgent_flag" type="checkbox" /><span><strong>Berdampak pada kegiatan yang sedang berlangsung.</strong> Koordinator tetap menentukan prioritas akhir.</span></label>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}{progress ? <p className="alert alert-info" role="status">{progress}</p> : null}
    <button className="button button-primary justify-self-start" disabled={pending || !categoryId} type="submit">{pending ? "Memproses…" : "Kirim permintaan"}</button>
  </form>;
}
