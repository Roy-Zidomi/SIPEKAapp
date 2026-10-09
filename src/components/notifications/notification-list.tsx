"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { mutateApi } from "@/lib/http/client";
import { formatDateTime } from "@/lib/format/datetime";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  action_url: string;
  resource_type: string;
  is_read: boolean;
  created_at: string;
};

export function NotificationList({ initialItems }: { initialItems: NotificationItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [pendingId, setPendingId] = useState<string>();
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string>();

  async function markRead(id: string) {
    setPendingId(id);
    setError(undefined);
    try {
      await mutateApi(`/api/v1/notifications/${id}/read`, {});
      setItems((current) => current.map((item) => item.id === id ? { ...item, is_read: true } : item));
      // The unread count in the navigation is rendered by the server layout.
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Notifikasi gagal diperbarui.");
    } finally {
      setPendingId(undefined);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    setError(undefined);
    try {
      await mutateApi("/api/v1/notifications/read-all", {});
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Notifikasi gagal diperbarui.");
    } finally {
      setMarkingAll(false);
    }
  }

  const unread = items.filter((item) => !item.is_read).length;

  if (!items.length) {
    return <div className="panel p-8 text-center"><h2 className="text-lg font-semibold">Belum ada notifikasi</h2><p className="mt-2 text-sm text-[var(--foreground-muted)]">Pembaruan layanan yang ditujukan kepada Anda akan tampil di sini.</p></div>;
  }

  return <div className="grid gap-4">
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {unread ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-[var(--foreground-muted)]">{unread} notifikasi belum dibaca di halaman ini.</p><button className="button button-secondary" disabled={markingAll} type="button" onClick={markAllRead}>{markingAll ? "Memproses…" : "Tandai semua dibaca"}</button></div> : null}
    {items.map((item) => <article className={`panel p-5 ${item.is_read ? "" : "border-l-4 border-l-[var(--accent-strong)]"}`} key={item.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{item.title}</h2>{!item.is_read ? <span className="badge badge-warning">Baru</span> : null}</div>
          <p className="mt-2 text-sm leading-6">{item.body}</p>
          <p className="mt-2 text-xs text-[var(--foreground-muted)]">{formatDateTime(item.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!item.is_read ? <button className="button button-secondary" disabled={pendingId === item.id} type="button" onClick={() => markRead(item.id)}>{pendingId === item.id ? "Memproses…" : "Tandai dibaca"}</button> : null}
          <Link className="button button-primary" href={item.action_url}>Buka detail</Link>
        </div>
      </div>
    </article>)}
  </div>;
}
