"use client";

import { Broadcast, CalendarBlank, ClockCounterClockwise, Megaphone, type Icon } from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { AnnouncementTicketLink } from "@/components/announcements/announcement-ticket";
import { announcementBadgeClass } from "@/components/announcements/announcement-views";
import { campusLocalToIso, campusLocalValue, formatDateTime } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";
import {
  announcementKindLabels,
  announcementKinds,
  announcementPhase,
  announcementScope,
  type Announcement,
} from "@/modules/announcements/model";
import type { Role } from "@/modules/tickets/domain";

type Option = { id: string; name: string };

function AnnouncementForm({ announcement, buildings, domains, now, viewerRole, onDone, onCancel }: {
  viewerRole: Role;
  announcement?: Announcement;
  buildings: Option[];
  domains: Option[];
  now: string;
  onDone: (message: string) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const prefix = announcement ? `edit-${announcement.id}` : "new";
  const defaultEnd = new Date(new Date(now).getTime() + 4 * 3_600_000);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true); setError(undefined);
    const body = {
      kind: form.get("kind"),
      title: form.get("title"),
      body: form.get("body"),
      building_id: form.get("building_id") || null,
      service_domain_id: form.get("service_domain_id") || null,
      starts_at: campusLocalToIso(form.get("starts_at")),
      ends_at: campusLocalToIso(form.get("ends_at")),
      ticket_number: form.get("ticket_number") || null,
    };
    try {
      if (announcement) {
        await mutateApi(`/api/v1/announcements/${announcement.id}`, { ...body, expected_version: announcement.version }, "PATCH");
        onDone("Pengumuman diperbarui.");
      } else {
        await mutateApi("/api/v1/announcements", body);
        formElement.reset();
        onDone("Pengumuman diterbitkan dan langsung tampil bagi semua pengguna sesuai waktunya.");
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pengumuman gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally { setPending(false); }
  }

  return <form aria-label={announcement ? `Ubah pengumuman ${announcement.title}` : "Terbitkan pengumuman"} className="grid gap-4" onSubmit={submit}>
    <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
      <div><label className="form-label" htmlFor={`${prefix}-kind`}>Jenis</label><select className="form-control" defaultValue={announcement?.kind ?? "DISRUPTION"} id={`${prefix}-kind`} name="kind">{announcementKinds.map((kind) => <option key={kind} value={kind}>{announcementKindLabels[kind]}</option>)}</select></div>
      <div><label className="form-label" htmlFor={`${prefix}-title`}>Judul</label><input className="form-control" defaultValue={announcement?.title} id={`${prefix}-title`} maxLength={160} minLength={5} name="title" placeholder="Contoh: Wi-Fi GKU sedang gangguan" required /></div>
    </div>
    <div><label className="form-label" htmlFor={`${prefix}-body`}>Keterangan (opsional)</label><textarea className="form-control min-h-24 resize-y" defaultValue={announcement?.body} id={`${prefix}-body`} maxLength={2000} name="body" placeholder="Dampak, area yang terdampak, dan alternatif sementara." /></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className="form-label" htmlFor={`${prefix}-building`}>Gedung</label><select className="form-control" defaultValue={announcement?.building_id ?? ""} id={`${prefix}-building`} name="building_id"><option value="">Seluruh kampus</option>{buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}</select></div>
      <div><label className="form-label" htmlFor={`${prefix}-domain`}>Layanan</label><select className="form-control" defaultValue={announcement?.service_domain_id ?? ""} id={`${prefix}-domain`} name="service_domain_id"><option value="">Semua layanan</option>{domains.map((domain) => <option key={domain.id} value={domain.id}>{domain.name}</option>)}</select></div>
      <div><label className="form-label" htmlFor={`${prefix}-starts`}>Mulai</label><input className="form-control" defaultValue={campusLocalValue(announcement?.starts_at ?? now)} id={`${prefix}-starts`} name="starts_at" required type="datetime-local" /></div>
      <div><label className="form-label" htmlFor={`${prefix}-ends`}>Berlaku sampai</label><input className="form-control" defaultValue={campusLocalValue(announcement?.ends_at ?? defaultEnd)} id={`${prefix}-ends`} name="ends_at" required type="datetime-local" /></div>
    </div>
    {viewerRole === "COORDINATOR"
      ? <div><label className="form-label" htmlFor={`${prefix}-ticket`}>Nomor laporan terkait (opsional)</label><input className="form-control font-mono" defaultValue={announcement?.ticket?.ticket_number ?? ""} id={`${prefix}-ticket`} maxLength={40} name="ticket_number" placeholder="SIPEKA-2026-000123" /><p className="mt-2 text-xs text-[var(--foreground-muted)]">Laporan yang melacak gangguan ini. Pelapor yang terdampak dapat mengikutinya untuk menerima kabar perkembangan tanpa membuat laporan baru.</p></div>
      : <input name="ticket_number" type="hidden" value={announcement?.ticket?.ticket_number ?? ""} />}
    <p className="text-xs text-[var(--foreground-muted)]">Waktu dalam WIB. Pengumuman hilang sendiri setelah waktu berlaku habis, paling lama 31 hari; perpanjang dengan mengubahnya atau akhiri lebih awal bila sudah pulih.</p>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    <div className="flex flex-wrap gap-3">
      <button className="button button-primary" disabled={pending} type="submit">{pending ? "Menyimpan…" : announcement ? "Simpan perubahan" : "Terbitkan pengumuman"}</button>
      {onCancel ? <button className="button button-secondary" disabled={pending} type="button" onClick={onCancel}>Batal</button> : null}
    </div>
  </form>;
}

function EndForm({ announcement, onDone, onCancel }: { announcement: Announcement; onDone: (message: string) => void; onCancel: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const upcoming = announcementPhase(announcement) === "UPCOMING";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/announcements/${announcement.id}/end`, {
        expected_version: announcement.version,
        note: new FormData(formElement).get("note"),
      });
      onDone(upcoming ? "Pengumuman dibatalkan." : "Pengumuman diakhiri dan dipindahkan ke riwayat.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pengumuman gagal diakhiri.");
      showFieldErrors(formElement, caught);
    } finally { setPending(false); }
  }

  return <form aria-label={`Akhiri pengumuman ${announcement.title}`} className="grid gap-3" onSubmit={submit}>
    <div><label className="form-label" htmlFor={`end-${announcement.id}`}>Catatan penutupan (opsional)</label><input className="form-control" id={`end-${announcement.id}`} maxLength={500} name="note" placeholder={upcoming ? "Contoh: Pekerjaan ditunda" : "Contoh: Sudah pulih pukul 14.30"} /></div>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    <div className="flex flex-wrap gap-3">
      <button className="button button-danger" disabled={pending} type="submit">{pending ? "Memproses…" : upcoming ? "Batalkan pengumuman" : "Akhiri sekarang"}</button>
      <button className="button button-secondary" disabled={pending} type="button" onClick={onCancel}>Batal</button>
    </div>
  </form>;
}

function AnnouncementItem({ announcement, canManage, buildings, domains, now, viewerRole, onDone }: {
  viewerRole: Role;
  announcement: Announcement;
  canManage: boolean;
  buildings: Option[];
  domains: Option[];
  now: string;
  onDone: (message: string) => void;
}) {
  const [mode, setMode] = useState<"VIEW" | "EDIT" | "END">("VIEW");
  const phase = announcementPhase(announcement, new Date(now));
  const finish = (message: string) => { setMode("VIEW"); onDone(message); };

  return <li className="grid gap-3 p-5" id={`pengumuman-${announcement.id}`}>
    <div className="flex flex-wrap items-center gap-2">
      <span className={`badge ${announcementBadgeClass[announcement.kind]}`}>{announcementKindLabels[announcement.kind]}</span>
      <span className="text-sm text-[var(--foreground-muted)]">{announcementScope(announcement)}</span>
    </div>
    <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{announcement.title}</h3>
    {announcement.body ? <p className="whitespace-pre-line text-sm leading-6 [overflow-wrap:anywhere]">{announcement.body}</p> : null}
    {announcement.ticket ? <p className="text-sm"><AnnouncementTicketLink ticket={announcement.ticket} viewerRole={viewerRole} /></p> : null}
    <p className="text-sm text-[var(--foreground-muted)]">
      {phase === "OVER"
        ? announcement.ended_at
          ? `Diakhiri ${formatDateTime(announcement.ended_at)}${announcement.end_note ? `: ${announcement.end_note}` : ""}`
          : `Berakhir ${formatDateTime(announcement.ends_at)}`
        : `Berlaku ${formatDateTime(announcement.starts_at)} sampai ${formatDateTime(announcement.ends_at)}`}
      {" · "}Diperbarui {formatDateTime(announcement.updated_at)}
    </p>
    {canManage && phase !== "OVER" ? mode === "VIEW"
      ? <div className="flex flex-wrap gap-2">
        <button className="button button-secondary button-compact" type="button" onClick={() => setMode("EDIT")}>Ubah</button>
        <button className="button button-secondary button-compact" type="button" onClick={() => setMode("END")}>{phase === "UPCOMING" ? "Batalkan" : "Akhiri"}</button>
      </div>
      : mode === "EDIT"
        ? <AnnouncementForm announcement={announcement} buildings={buildings} domains={domains} now={now} viewerRole={viewerRole} onCancel={() => setMode("VIEW")} onDone={finish} />
        : <EndForm announcement={announcement} onCancel={() => setMode("VIEW")} onDone={finish} />
      : null}
  </li>;
}

function Section({ title, icon: SectionIcon, empty, items, ...rest }: {
  viewerRole: Role;
  title: string;
  icon: Icon;
  empty: string;
  items: Announcement[];
  canManage: boolean;
  buildings: Option[];
  domains: Option[];
  now: string;
  onDone: (message: string) => void;
}) {
  return <section aria-label={title} className="panel mt-6 overflow-hidden">
    <h2 className="card-title border-b border-[var(--border)] p-5 text-xl"><SectionIcon aria-hidden="true" className="card-title-icon" size={20} />{title}</h2>
    {items.length
      ? <ul className="divide-y divide-[var(--border)]">{items.map((item) => <AnnouncementItem announcement={item} key={item.id} {...rest} />)}</ul>
      : <p className="p-5 text-sm text-[var(--foreground-muted)]">{empty}</p>}
  </section>;
}

export function AnnouncementManager({ current, recent, canManage, buildings, domains, now, viewerRole }: {
  viewerRole: Role;
  current: Announcement[];
  recent: Announcement[];
  canManage: boolean;
  buildings: Option[];
  domains: Option[];
  now: string;
}) {
  const [notice, setNotice] = useState<string>();
  const at = new Date(now);
  const active = current.filter((item) => announcementPhase(item, at) === "ACTIVE");
  const upcoming = current.filter((item) => announcementPhase(item, at) === "UPCOMING");
  const shared = { canManage, buildings, domains, now, viewerRole, onDone: setNotice };

  return <div>
    {notice ? <p className="alert alert-info mt-6" role="status">{notice}</p> : null}
    {canManage ? <section aria-labelledby="announcement-new-title" className="panel mt-6 p-5 sm:p-6">
      <h2 className="card-title text-xl" id="announcement-new-title"><Megaphone aria-hidden="true" className="card-title-icon" size={20} />Terbitkan pengumuman</h2>
      <p className="mb-5 mt-1 text-sm text-[var(--foreground-muted)]">Pengumuman tampil di setiap halaman dan pada formulir laporan, helpdesk, serta halaman ruang yang terkait. Tidak ada notifikasi atau email yang dikirim per akun.</p>
      <AnnouncementForm buildings={buildings} domains={domains} now={now} viewerRole={viewerRole} onDone={setNotice} />
    </section> : null}
    <Section empty="Tidak ada gangguan atau pemeliharaan yang sedang berlangsung." icon={Broadcast} items={active} title="Sedang berlaku" {...shared} />
    <Section empty="Belum ada pemeliharaan terjadwal." icon={CalendarBlank} items={upcoming} title="Akan datang" {...shared} />
    <Section empty="Tidak ada pengumuman yang berakhir dalam 30 hari terakhir." icon={ClockCounterClockwise} items={recent} title="Riwayat 30 hari" {...shared} />
  </div>;
}
