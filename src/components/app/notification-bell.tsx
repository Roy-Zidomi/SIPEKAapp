"use client";

import { Bell } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { formatDateTime } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";

export type BellAnnouncement = { id: string; title: string; kindLabel: string; badgeClass: string; meta: string };
export type BellNotification = { id: string; title: string; body: string; action_url: string; is_read: boolean; created_at: string };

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
    if (next && announcements.length) markSeen(announcements.map((item) => item.id));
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
        <Bell aria-hidden="true" size={20} />
        {total ? <span aria-hidden="true" className="bell-count">{total > 99 ? "99+" : total}</span> : null}
      </button>
      {open ? (
        <div aria-label="Pusat notifikasi" className="bell-panel" id={panelId} role="region">
          <div className="bell-panel-head">
            <p className="font-semibold">Notifikasi</p>
            {unread ? (
              <button className="bell-link" disabled={markingAll} onClick={markAllRead} type="button">
                {markingAll ? "Memproses…" : "Tandai semua dibaca"}
              </button>
            ) : null}
          </div>

          {announcements.length ? (
            <section aria-label="Pengumuman layanan" className="bell-section">
              <p className="bell-section-title">Pengumuman layanan</p>
              <ul>
                {announcements.map((item) => (
                  <li key={item.id}>
                    <Link className="bell-item" href={`/app/announcements#pengumuman-${item.id}`} onClick={() => setOpen(false)}>
                      <span className={`badge ${item.badgeClass} justify-self-start`}>{item.kindLabel}</span>
                      <span className="bell-item-title">{item.title}</span>
                      <span className="bell-item-meta">{item.meta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-label="Notifikasi terbaru" className="bell-section">
            {announcements.length ? <p className="bell-section-title">Untuk Anda</p> : null}
            {notifications.length ? (
              <ul>
                {notifications.map((item) => (
                  <li key={item.id}>
                    <Link className={`bell-item ${isRead(item) ? "" : "bell-item-unread"}`} href={item.action_url} onClick={() => openNotification(item)}>
                      <span className="bell-item-title">
                        {isRead(item) ? null : <span className="bell-dot"><span className="sr-only">Belum dibaca: </span></span>}
                        {item.title}
                      </span>
                      <span className="bell-item-body">{item.body}</span>
                      <span className="bell-item-meta">{formatDateTime(item.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bell-empty">Belum ada notifikasi untuk Anda.</p>
            )}
          </section>

          <div className="bell-panel-foot">
            <Link className="bell-link" href="/app/notifications" onClick={() => setOpen(false)}>Lihat semua notifikasi</Link>
            {announcements.length ? <Link className="bell-link" href="/app/announcements" onClick={() => setOpen(false)}>Semua pengumuman</Link> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
