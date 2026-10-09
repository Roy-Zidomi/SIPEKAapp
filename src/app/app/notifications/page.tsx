import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { PushNotificationControl } from "@/components/notifications/push-notification-control";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotificationsPage() {
  const actor = await requirePageActor();
  const rows = await withActorTransaction(actor, (tx) => tx<Array<{
    id: string;
    title: string;
    body: string;
    action_url: string;
    resource_type: string;
    is_read: boolean;
    created_at: Date;
  }>>`
    select notification.id, notification.title, notification.body, notification.action_url,
      notification.resource_type, notification.is_read, notification.created_at
    from app.notifications notification
    order by notification.created_at desc
    limit 100
  `);
  const items = rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() }));

  return <div>
    <p className="eyebrow">Pusat pemberitahuan</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Notifikasi Anda</h1>
    <p className="mb-7 mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Hanya pembaruan yang ditujukan kepada akun Anda yang ditampilkan.</p>
    <PushNotificationControl />
    <NotificationList initialItems={items} />
  </div>;
}
