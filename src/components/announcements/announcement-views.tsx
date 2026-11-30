import { Megaphone } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

import { AnnouncementTicketLink } from "@/components/announcements/announcement-ticket";
import { formatDateTime } from "@/lib/format/datetime";
import {
  announcementKindLabels,
  announcementPhase,
  announcementScope,
  type Announcement,
} from "@/modules/announcements/model";
import type { Role } from "@/modules/tickets/domain";

// Presentational pieces shared by server pages and client forms; no state.

export const announcementBadgeClass = {
  DISRUPTION: "badge-danger",
  MAINTENANCE: "badge-warning",
  INFO: "badge-info",
} as const;

/** "sampai 9 Okt 2026, 15.00" while in force, "mulai …" before it starts. */
export function announcementTiming(item: Announcement, now = new Date()) {
  return announcementPhase(item, now) === "UPCOMING"
    ? `mulai ${formatDateTime(item.starts_at)}, sampai ${formatDateTime(item.ends_at)}`
    : `sampai ${formatDateTime(item.ends_at)}`;
}

/** The strip above every page while announcements are in force or about to start. */
export function AnnouncementBanner({ items, now }: { items: Announcement[]; now: string }) {
  if (!items.length) return null;
  const shown = items.slice(0, 3);
  const at = new Date(now);
  return <section aria-label="Pengumuman layanan" className="mb-6 grid gap-2">
    <ul className="grid gap-2">
      {shown.map((item) => <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm" key={item.id}>
        <span className={`badge ${announcementBadgeClass[item.kind]}`}>{announcementKindLabels[item.kind]}</span>
        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{item.title}</span>
        <span className="text-[var(--foreground-muted)]">{announcementScope(item)} · {announcementTiming(item, at)}</span>
      </li>)}
    </ul>
    <Link className="justify-self-start text-sm font-semibold text-[var(--accent-strong)]" href="/app/announcements">
      {items.length > shown.length ? `Lihat semua ${items.length} pengumuman` : "Lihat detail pengumuman"}
    </Link>
  </section>;
}

/**
 * Shown next to a report or helpdesk form, so a known problem is not reported
 * again; a linked report can be followed from here instead.
 */
export function KnownIssues({ items, intro, viewerRole }: { items: Announcement[]; intro?: string; viewerRole: Role }) {
  if (!items.length) return null;
  return <section aria-label="Gangguan yang sudah diketahui" className="alert alert-warning grid gap-3">
    <div>
      <h3 className="card-title"><Megaphone aria-hidden="true" className="card-title-icon" size={18} />Gangguan dan pemeliharaan yang sudah diketahui</h3>
      <p className="mt-1 text-sm">{intro ?? "Bila masalah Anda sama dengan salah satu di bawah ini, tim sudah menanganinya dan Anda tidak perlu melapor lagi."}</p>
    </div>
    <ul className="grid gap-2">
      {items.map((item) => <li className="text-sm" key={item.id}>
        <span className="font-semibold [overflow-wrap:anywhere]">{item.title}</span>
        <span className="block opacity-90">{announcementKindLabels[item.kind]} · {announcementScope(item)} · {announcementTiming(item)}</span>
        {item.body ? <span className="mt-1 block whitespace-pre-line [overflow-wrap:anywhere]">{item.body}</span> : null}
        {item.ticket ? <AnnouncementTicketLink ticket={item.ticket} viewerRole={viewerRole} /> : null}
      </li>)}
    </ul>
  </section>;
}
