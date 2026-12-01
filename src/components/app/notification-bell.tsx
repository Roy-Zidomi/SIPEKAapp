"use client";

import {
  ArrowRight,
  Bell,
  BellSimpleSlash,
  CalendarCheck,
  Checks,
  ClipboardText,
  DoorOpen,
  Info,
  Lifebuoy,
  Package,
  WarningCircle,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { campusTimeZone, formatDateTime } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";

export type BellAnnouncement = { id: string; kind: "DISRUPTION" | "MAINTENANCE" | "INFO"; title: string; kindLabel: string; meta: string };
export type BellNotification = {
  id: string;
  title: string;
  body: string;
  action_url: string;
  resource_type: string;
  is_read: boolean;
  created_at: string;
};

// Announcements are not per-user records, so "seen" lives in this browser only.
const seenKey = "sipeka-seen-announcements";
const seenEvent = "sipeka-seen-announcements";

function readSeen(): string {
  try {
    return window.localStorage.getItem(seenKey) ?? "";
  } catch {
    return "";
  }
}

function subscribeSeen(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(seenEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(seenEvent, onChange);
  };
}

function markSeen(ids: string[]) {
  try {
    const kept = readSeen().split(",").filter(Boolean);
    const next = [...new Set([...ids, ...kept])].slice(0, 50);
    window.localStorage.setItem(seenKey, next.join(","));
    window.dispatchEvent(new Event(seenEvent));
  } catch {
    // Storage blocked: the announcements simply keep counting as new.
  }
}

const announcementIcons: Record<BellAnnouncement["kind"], Icon> = { DISRUPTION: WarningCircle, MAINTENANCE: Wrench, INFO: Info };

function notificationIcon(item: BellNotification): Icon {
  if (item.action_url.startsWith("/app/helpdesk")) return Lifebuoy;
  if (item.resource_type === "BOOKING") return CalendarCheck;
  if (item.resource_type === "LOAN") return Package;
  if (item.resource_type === "READINESS") return DoorOpen;
  return ClipboardText;
}

const campusDay = new Intl.DateTimeFormat("en-CA", { timeZone: campusTimeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const campusClock = new Intl.DateTimeFormat("id-ID", { timeZone: campusTimeZone, hour: "2-digit", minute: "2-digit" });
const dayMs = 24 * 60 * 60 * 1000;

/** "Baru saja", "12 mnt lalu", "3 jam lalu", "Kemarin, 20.44", or the full date. */
function relativeTime(iso: string, now: number) {
  const at = new Date(iso);
  const minutes = Math.floor((now - at.getTime()) / 60000);
  const today = campusDay.format(now);
  const day = campusDay.format(at);
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  if (day === today) return `${Math.floor(minutes / 60)} jam lalu`;
  if (day === campusDay.format(now - dayMs)) return `Kemarin, ${campusClock.format(at)}`;
  return formatDateTime(at);
}

function dayGroup(iso: string, now: number) {
  const day = campusDay.format(new Date(iso));
  if (day === campusDay.format(now)) return "Hari ini";
  if (day === campusDay.format(now - dayMs)) return "Kemarin";
  return "Lebih awal";
}

/**
 * The bell in the top corner: unread notifications plus announcements this
 * browser has not opened yet, with the latest of both in a panel.
 */
export function NotificationBell({ announcements, notifications, unreadCount, idSuffix }: {
  announcements: BellAnnouncement[];
  notifications: BellNotification[];
  unreadCount: number;
  idSuffix: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [now, setNow] = useState(0);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [allRead, setAllRead] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  // A new count from the server replaces the optimistic "all read".
  const [serverCount, setServerCount] = useState(unreadCount);
  if (serverCount !== unreadCount) {
    setServerCount(unreadCount);
    setAllRead(false);
  }
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const seen = useSyncExternalStore(subscribeSeen, readSeen, () => null);

  const seenIds = new Set((seen ?? "").split(",").filter(Boolean));
  // Before hydration the browser's list is unknown, so only server counts show.
  const newAnnouncements = seen === null ? 0 : announcements.filter((item) => !seenIds.has(item.id)).length;
  const isRead = (item: BellNotification) => allRead || item.is_read || readIds.has(item.id);
  const readHere = notifications.filter((item) => !item.is_read && readIds.has(item.id)).length;
  const unread = allRead ? 0 : Math.max(0, unreadCount - readHere);
  const total = unread + newAnnouncements;
  const panelId = `notification-panel-${idSuffix}`;

  const shown = tab === "unread" ? notifications.filter((item) => !isRead(item)) : notifications;
  const groups: Array<{ label: string; items: BellNotification[] }> = [];
  for (const item of shown) {
    const label = dayGroup(item.created_at, now);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setNow(Date.now());
    if (announcements.length) markSeen(announcements.map((item) => item.id));
  }

  function openNotification(item: BellNotification) {
    setOpen(false);
    if (isRead(item)) return;
    setReadIds((current) => new Set(current).add(item.id));
    mutateApi(`/api/v1/notifications/${item.id}/read`, {}).then(() => router.refresh(), () => undefined);
  }

  async function markAllRead() {
    setMarkingAll(true);
    try {
      await mutateApi("/api/v1/notifications/read-all", {});
      setAllRead(true);
      router.refresh();
    } catch {
      // The full notifications page shows the error and lets the person retry.
    } finally {
      setMarkingAll(false);
    }
  }

  const label = total ? `Notifikasi, ${total} baru` : "Notifikasi";

  return (
    <div className="bell" ref={wrapper}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={label}
        className="bell-button"
        onClick={toggle}
        ref={button}
        title={label}
        type="button"
      >
        <Bell aria-hidden="true" size={20} weight={open ? "fill" : "regular"} />
        {total ? <span aria-hidden="true" className="bell-count">{total > 99 ? "99+" : total}</span> : null}
      </button>
      {open ? (
        <div aria-label="Pusat notifikasi" className="bell-panel" id={panelId} role="region">
          <div className="bell-head">
            <div className="bell-head-row">
              <p className="bell-heading">Notifikasi</p>
              {unread ? (
                <button className="bell-mark-all" disabled={markingAll} onClick={markAllRead} type="button">
                  <Checks aria-hidden="true" size={16} />
                  {markingAll ? "Memproses…" : "Tandai semua dibaca"}
                </button>
              ) : null}
            </div>
            <div aria-label="Saring notifikasi" className="bell-tabs" role="group">
              <button aria-pressed={tab === "all"} className="bell-tab" onClick={() => setTab("all")} type="button">Semua</button>
              <button aria-pressed={tab === "unread"} className="bell-tab" onClick={() => setTab("unread")} type="button">
                Belum dibaca{unread ? <span className="bell-tab-count">{unread > 99 ? "99+" : unread}</span> : null}
              </button>
            </div>
          </div>

          <div className="bell-body">
            {tab === "all" && announcements.length ? (
              <section aria-label="Pengumuman layanan" className="bell-group">
                <p className="bell-group-title">Pengumuman layanan</p>
                <ul>
                  {announcements.map((item) => {
                    const KindIcon = announcementIcons[item.kind];
                    return (
                      <li key={item.id}>
                        <Link className="bell-row" href={`/app/announcements#pengumuman-${item.id}`} onClick={() => setOpen(false)}>
                          <span className={`bell-icon bell-icon-${item.kind.toLowerCase()}`}><KindIcon aria-hidden="true" size={18} weight="duotone" /></span>
                          <span className="bell-text">
                            <span className={`bell-kind bell-kind-${item.kind.toLowerCase()}`}>{item.kindLabel}</span>
                            <span className="bell-title">{item.title}</span>
                            <span className="bell-time">{item.meta}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {groups.map((group) => (
              <section aria-label={group.label} className="bell-group" key={group.label}>
                <p className="bell-group-title">{group.label}</p>
                <ul>
                  {group.items.map((item) => {
                    const TypeIcon = notificationIcon(item);
                    const fresh = !isRead(item);
                    return (
                      <li key={item.id}>
                        <Link className={`bell-row ${fresh ? "bell-row-unread" : ""}`} href={item.action_url} onClick={() => openNotification(item)}>
                          <span className="bell-icon"><TypeIcon aria-hidden="true" size={18} /></span>
                          <span className="bell-text">
                            <span className="bell-title">{fresh ? <span className="sr-only">Belum dibaca: </span> : null}{item.title}</span>
                            <span className="bell-body-text">{item.body}</span>
                            <time className="bell-time" dateTime={item.created_at} title={formatDateTime(item.created_at)}>{relativeTime(item.created_at, now)}</time>
                          </span>
                          {fresh ? <span aria-hidden="true" className="bell-dot" /> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {!groups.length && !(tab === "all" && announcements.length) ? (
              <div className="bell-empty">
                <span className="bell-empty-icon"><BellSimpleSlash aria-hidden="true" size={22} /></span>
                <p className="font-semibold">{tab === "unread" ? "Semua sudah dibaca" : "Belum ada notifikasi"}</p>
                <p className="text-sm text-[var(--foreground-muted)]">
                  {tab === "unread" ? "Pembaruan baru akan muncul di sini." : "Pembaruan layanan untuk Anda akan muncul di sini."}
                </p>
              </div>
            ) : null}
            {tab === "unread" && unread > shown.length && shown.length ? (
              <p className="bell-more">{unread - shown.length} notifikasi lain yang belum dibaca ada di halaman Notifikasi.</p>
            ) : null}
          </div>

          <Link className="bell-foot" href="/app/notifications" onClick={() => setOpen(false)}>
            Lihat semua notifikasi
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
